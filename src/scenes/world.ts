import Phaser from 'phaser'
import { featureEnabled, onPresentationChange } from '../presentation/mode'
import { registerResources } from '../presentation/resources'
import { RoomChunks, SceneDetail } from '../presentation/scene-cache'
import { gameAudio } from '../presentation/audio/game-audio'
import { EnvironmentArt } from '../presentation/environment-art'
import { ActorRenderer, ResidentSprite } from '../presentation/actors/renderer'
import { actorAction } from '../presentation/actors/appearance'
import { effectiveDpr, qualityChanges, renderQuality } from '../ui/render-quality'
import { motionDisabled } from '../ui/motion'
import type { Controller, ItemKind, Kind, Resident, Room } from '../core/types'
import { ENEMY_TYPES, ITEM_TYPES, ROOM_TYPES, RULES } from '../config/balance'
import { bindGestures, type Point } from '../input/gestures'
import { workerCap, maxHP, medicalStorage } from '../systems/game'
import { prepareBattleFrames } from './battle'
import { RaidPresentation, preloadRaidPresentation } from './raid-presentation'
import {
  TRAINING_ROOM_KINDS,
  dispatchAction,
  isPopulationV03Enabled,
  isTrainingRoomKind,
  placeRoomKind,
  queryCanBuild,
  queryLifeStatus,
  queryPortraitIndex,
  queryPopulationStatus,
  queryRoomWidth as roomWidth,
  queryTrainingStatus,
  queryUnpoweredRooms,
  readState,
  roomSpec,
  roomTrainingStat,
  type GrowthViewAdapter,
  type PresentationController,
  type PresentationKind,
  type PresentationResident,
  type PresentationRoom,
  type PresentationState,
} from '../ui/growth-view'
import {
  ANIM_SHEET_ROWS,
  Chamber, RoomCaptions,
  FLOOR,
  TILE,
  lettering,
  prepareRoomFrames,
  registerResidentAnims,
  type AnimClipName,
} from './chamber'
import {
  floorFootY,
  planResidentRoute,
  sampleResidentRoute,
  updateRouteEndpoint,
  type RouteSegment,
} from './walking'

export type ResidentVisualState =
  | 'idle'
  | 'walk'
  | 'lift-enter'
  | 'lift-ride'
  | 'lift-exit'
  | 'work'
  | 'train'
  | 'pair'
  | 'combat'
  | 'hit'
  | 'dead'
  | 'firefight'
  | 'evade'

interface Site {
  x: number
  y: number
  width: number
}

interface Workstation {
  x: number
  y: number
  flip: boolean
  slot: number
}

interface Walker {
  image: ResidentSprite
  shadow: Phaser.GameObjects.Image
  weapon?: Phaser.GameObjects.Image
  readyTag?: Phaser.GameObjects.Container
  readyBg?: Phaser.GameObjects.Graphics
  readyLabel?: Phaser.GameObjects.Text
  readyStyleKey?: string
  phase: number
  stagger: number
  timeScale: number
  skinIndex: number
  home: string
  groundPos: Point
  baseStation: Point
  routePlan: RouteSegment[]
  routeStartedAt: number
  stationedAt: number
  activeLiftCol: number | null
  state: ResidentVisualState
  animKey: string
  hp: number
  lastHit: number
  recoveredUntil: number
  revived: boolean
  lastX: number
  lastFlip: boolean
}

const clamp = Phaser.Math.Clamp
const art = import.meta.env.BASE_URL + 'assets/art/'
const gateStationX = (left: number, width: number, occupied: number, capacity: number) =>
  left + 42 + (width - 64) * (occupied + .5) / capacity

const weaponSpecs = Object.values(ITEM_TYPES).filter(item => item.slot === 'weapon')

// Idle and walking props have a grip drawn for each body frame. At work,
// while training and while fighting a fire the prop rides at the belt.
function followWeapon(weapon: Phaser.GameObjects.Image, body: Phaser.GameObjects.Sprite) {
  const frame = String(body.frame.name)
  const aiming = frame.startsWith('aim:')
  const pose = aiming ? 'idle:0' : weapon.texture.has(frame) ? frame : 'stowed'
  if (weapon.frame.name !== pose) weapon.setFrame(pose)
  // Move the canonical idle grip onto the foremost hand of the aimed pose.
  const col = aiming ? Number(frame.at(-1)) : 0
  const offsetX = aiming ? [13,14,10,15][col] : 0
  const offsetY = aiming ? [-5,-7,-10,-5][col] : 0
  weapon.setPosition(body.x + (body.flipX ? -1 : 1) * offsetX, body.y + offsetY).setFlipX(body.flipX)
    .setScale(body.scaleX, body.scaleY).setAlpha(body.alpha)
}

class ShelterScene extends Phaser.Scene {
  // Logical viewport and all gesture/culling coordinates are in unrotated CSS pixels.
  private viewport: { width: number; height: number }
  private foreground!: Phaser.GameObjects.Container
  // Bake one atlas set, shared by every resident and every quality level.
  private readonly artDensity = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1)))
  private readonly spriteScale = 1 / this.artDensity
  private readonly cabScale = this.spriteScale * 0.93
  private sky!: Phaser.GameObjects.Image
  private skyFill!: Phaser.GameObjects.Rectangle
  private soil!: Phaser.GameObjects.TileSprite
  private backdrop!: Phaser.GameObjects.RenderTexture
  private backdropSource!: Phaser.GameObjects.Container
  private staticWorld!: Phaser.GameObjects.Container
  private interiors!: Phaser.GameObjects.Container
  private backdropDirty = true
  private captions?: RoomCaptions
  private chunks!: RoomChunks
  private chunkLayer!: Phaser.GameObjects.Container
  private nextChunkBakeAt = 0
  private lastReconciled?: PresentationState
  private cameraMovedAt = -Infinity
  private previousProjection = ''
  private directScene = false
  private activeRooms: Chamber[] = []
  private detail = new SceneDetail()
  private detailUpdatedAt = -Infinity
  private sceneV2 = featureEnabled('scene')
  private visibleBounds = { left: 0, right: 0, top: 0, bottom: 0 }
  private readonly duties = new Map<string, {
    station: Workstation
    life: ReturnType<typeof queryLifeStatus>
    training: ReturnType<typeof queryTrainingStatus>
  }>()
  private world!: Phaser.GameObjects.Container
  private rooms!: Phaser.GameObjects.Container
  private liftCabs!: Phaser.GameObjects.Graphics
  private residents!: Phaser.GameObjects.Container
  private combatMarks!: Phaser.GameObjects.Graphics
  private outlines!: Phaser.GameObjects.Graphics
  private dragLayer!: Phaser.GameObjects.Container
  private dragGhostShadow!: Phaser.GameObjects.Image
  private readonly actorRenderer = new ActorRenderer()
  private dragGhost!: ResidentSprite
  private dragWeapon!: Phaser.GameObjects.Image
  private dragBadge!: Phaser.GameObjects.Container
  private dragBadgeBg!: Phaser.GameObjects.Graphics
  private dragBadgeText!: Phaser.GameObjects.Text
  private dragBadgeStyleKey = ''
  private sitesLayer!: Phaser.GameObjects.Graphics
  private depthMarkers: Phaser.GameObjects.Text[] = []
  private chambers = new Map<string, { key: string; view: Chamber }>()
  private people = new Map<string, Walker>()
  private sites: Site[] = []
  private sitesKey = ''
  private floorById = new Map<string, PresentationRoom>()
  private roster = new Map<string, PresentationResident[]>()
  private z = 1
  private offset: Point = { x: 0, y: 0 }
  private initialGround = 0
  private homeScale = 1
  private cut = new Set<string>()
  private hazardIds = new Set<string>()
  private combatRoomIds = new Set<string>()
  private raidView!: RaidPresentation
  private placing: PresentationKind | null = null
  private carrying: { id: string; position: Point } | null = null
  private lastSyncAt = 0
  private syncNext = 0
  private debugNext = 0
  private animClock = 0
  private lastFrameNow = 0
  private hiddenAt: number | null = null
  private bootSynced = false
  private connected = false
  private unbind?: () => void
  private unbindVisibility?: () => void
  private environmentArt!: EnvironmentArt
  private readonly qa = new URLSearchParams(location.search).get('qa') === '1'
  private readonly systemMotion = matchMedia('(prefers-reduced-motion: reduce)')
  private still = motionDisabled(this.systemMotion.matches)

  constructor(
    private host: HTMLElement,
    private control: Controller | PresentationController,
    private adapter?: GrowthViewAdapter
  ) {
    super({ key: 'shelter' })
    this.viewport = { width: Math.max(1, host.clientWidth), height: Math.max(1, host.clientHeight) }
  }

  preload() {
    preloadRaidPresentation(this, art, this.artDensity)
    this.load.svg('vector:panorama', art + 'landscape.svg', { width: 2048, height: 256 })
    for (const item of weaponSpecs) {
      this.load.svg('vector:' + item.icon, art + item.icon + '-carried.svg', {
        width: 192 * this.artDensity, height: 162 * this.artDensity,
      })
    }
    for (const kind of Object.keys(ENEMY_TYPES)) {
      this.load.svg('vector:' + kind + '-anim', art + kind + '-anim.svg', {
        width: 256 * this.artDensity, height: 176 * this.artDensity,
      })
    }
    this.load.svg('vector:fire', art + 'fire.svg', { width: 288, height: 128 })
    this.load.svg('vector:earth', art + 'earth.svg', { width: 512, height: 384 })
    const roomKinds = new Set<string>([...Object.keys(ROOM_TYPES), ...TRAINING_ROOM_KINDS])
    for (const kind of roomKinds) {
      this.load.svg('vector:' + kind, art + kind + '.svg', {
        width: (kind === 'lift' ? TILE : TILE * 2) * this.artDensity,
        height: FLOOR * this.artDensity,
      })
    }
    for (let i = 0; i < 6; i++) {
      this.load.svg('vector:person' + i + '-combat', art + 'person-' + i + '-combat.svg', {
        width: 256 * this.artDensity, height: 216 * this.artDensity,
      })
      this.load.svg('vector:person' + i + '-anim', art + 'person-' + i + '-anim.svg', {
        width: 128 * this.artDensity,
        height: 54 * this.artDensity * ANIM_SHEET_ROWS.length,
      })
    }
  }

  create() {
    // Bake each shared vector illustration once into a Canvas texture for fast mobile drawImage blits.
    for (const key of this.textures.getTextureKeys()) {
      if (!key.startsWith('vector:')) continue
      const source = this.textures.get(key).getSourceImage() as HTMLImageElement
      // These bitmaps are immutable. CanvasTexture would also retain a full ImageData copy.
      const bitmap = document.createElement('canvas')
      bitmap.width = source.width
      bitmap.height = source.height
      bitmap.getContext('2d')!.drawImage(source, 0, 0)
      const texture = this.textures.create(key.slice(7), bitmap)!
      texture.add('__BASE', 0, 0, 0, bitmap.width, bitmap.height)
      this.textures.remove(key)
    }
    for (const item of weaponSpecs) {
      const sheet = this.textures.get(item.icon)
      const w = sheet.source[0].width / 4
      const h = sheet.source[0].height / 3
      for (let col = 0; col < 4; col++) {
        sheet.add('idle:' + col, 0, col * w, 0, w, h)
        sheet.add('walk:' + col, 0, col * w, h, w, h)
      }
      sheet.add('stowed', 0, 0, 2 * h, w, h)
    }
    prepareBattleFrames(this)
    prepareRoomFrames(this)
    registerResidentAnims(this)
    if (this.qa) {
      const clips = Array.from({ length: 6 }, (_, i) => this.anims.getAnimsFromTexture('person' + i + '-anim'))
        .flat()
        .map((key) => this.anims.get(key))
      this.host.dataset.animationFrames = JSON.stringify(
        Object.fromEntries(
          clips.map((anim) => [
            anim.key,
            anim.frames.filter((f) => this.textures.get(f.textureKey).has(String(f.textureFrame))).length,
          ])
        )
      )
    }
    this.backdropSource = this.add.container().setVisible(false)
    this.backdrop = this.add.renderTexture(0, 0, this.scale.width, this.scale.height).setOrigin(0)
    this.skyFill = this.add.rectangle(0, 0, 1, 1, 0x86adb0).setOrigin(0).setVisible(false)
    this.sky = this.add.image(0, 0, 'panorama').setOrigin(0.5, 1)
    this.soil = this.add.tileSprite(0, 0, 1, 1, 'earth').setOrigin(0)
    this.staticWorld = this.add.container()
    this.interiors = this.add.container()
    this.world = this.add.container()
    this.sitesLayer = this.add.graphics()
    this.rooms = this.add.container()
    this.liftCabs = this.add.graphics()
    this.residents = this.add.container()
    this.combatMarks = this.add.graphics()
    this.outlines = this.add.graphics()

    this.dragLayer = this.add.container(0, 0).setVisible(false)
    this.dragGhostShadow = this.add.image(0, 0, 'fx', 'shadow').setDisplaySize(28, 8).setAlpha(0.75)
    this.dragGhost = this.add.existing(new ResidentSprite(this, 0, 0, 'person0-anim', 'idle:0',
      this.actorRenderer, this.artDensity))
      .setOrigin(0.5, 1)
      .setScale(this.spriteScale * 1.1)
      .setAlpha(0.86)
    this.dragWeapon = this.add.image(0, 0, '__WHITE').setOrigin(0.5, 1).setVisible(false)
    this.dragBadge = this.add.container(0, 0)
    this.dragBadgeBg = this.add.graphics()
    this.dragBadgeText = lettering(this, 0, -2, '', 10.5, '#1c2c25').setOrigin(0.5)
    this.dragBadge.add([this.dragBadgeBg, this.dragBadgeText])
    this.dragLayer.add([this.dragGhostShadow, this.dragGhost, this.dragWeapon, this.dragBadge])

    this.chunkLayer = this.add.container()
    this.chunks = new RoomChunks(this.chunkLayer)
    if (new URLSearchParams(location.search).get('roomCaptions') === 'on')
      this.captions = new RoomCaptions(this)
    this.staticWorld.add([this.sitesLayer, this.interiors, this.chunkLayer])
    this.backdropSource.add([this.skyFill, this.sky, this.soil, this.staticWorld])
    this.world.add([this.rooms, this.liftCabs, this.residents, this.combatMarks, this.outlines, this.dragLayer])

    this.raidView = new RaidPresentation(this, this.world, this.residents)

    for (let i = 0; i < RULES.grid.floors; i++) {
      this.depthMarkers.push(
        lettering(this, 0, 0, 'B' + String(i + 1).padStart(2, '0'), 10, '#b6c0ae')
          .setPadding(5, 3, 5, 3)
          .setBackgroundColor('#23302c')
          .setOrigin(0, 0.5)
          .setAlpha(0.84)
      )
    }

    document.documentElement.toggleAttribute('data-motion-off', this.still)
    this.foreground = this.add.container(0, 0, [this.world, ...this.depthMarkers])
    this.environmentArt = new EnvironmentArt(this, () => { this.syncNext = 0 })
    this.connected = true
    this.resizeViewport(this.host.clientWidth, this.host.clientHeight)
    this.home()
    this.sync()

    const modeListener = onPresentationChange(() => {
      this.sceneV2 = featureEnabled('scene')
      this.chunks.clear()
      for (const { view } of this.chambers.values()) view.releaseFirePool()
      this.detail = new SceneDetail()
      this.directScene = false
      this.backdropSource.setVisible(false)
      this.backdrop.setVisible(true)
      this.chunkLayer.setVisible(false)
      this.syncNext = 0
      this.project()
    })
    const unregister = registerResources('scene', () => this.resourceStats())
    let wakeFrame = 0
    const onHide = () => {
      cancelAnimationFrame(wakeFrame)
      if (this.hiddenAt !== null) return
      this.hiddenAt = performance.now()
      // Scene.update alone cannot stop Phaser's independent Canvas render pass.
      this.game.loop.sleep()
      this.raidView.resetMotion()
      // Rebind any live sprites to their baseline textures before releasing their bitmaps.
      if (this.environmentArt.suspend()) {
        for (const { view } of this.chambers.values()) view.refreshArt()
        this.environmentArt.trim()
      }
      if (this.sceneV2) {
        this.chunks.clear()
        for (const { view } of this.chambers.values()) view.releaseFirePool()
        this.backdrop.resize(2, 2, false)
        this.backdropDirty = true
      }
      this.actorRenderer.release()
      this.lastFrameNow = 0
      this.clearCarry()
    }
    const onShow = () => {
      if (document.hidden || this.hiddenAt === null) return
      this.raidView.resetMotion()
      this.environmentArt.resume()
      this.lastFrameNow = performance.now()
      if (this.hiddenAt !== null) {
        const away = Math.max(0, this.lastFrameNow - this.hiddenAt)
        this.hiddenAt = null
        if (away > 3_500 && !this.still) {
          this.animClock += Math.min(away, 60_000)
        }
      }
      if (this.scene.isPaused()) this.scene.resume()
      this.syncNext = 0
      this.backdropDirty = true
      this.debugNext = 0
      // TimeStep.wake() performs a synchronous game tick, including the Canvas
      // render. Start it on a visible frame after the lifecycle event returns.
      wakeFrame = requestAnimationFrame(() => {
        if (!document.hidden && this.hiddenAt === null && !this.game.loop.running) this.game.loop.wake()
      })
      for (const walker of this.people.values()) {
        if (walker.image.visible && !this.still) {
          if (walker.image.anims.isPaused) walker.image.anims.resume()
          else if (!walker.image.anims.isPlaying && walker.animKey && walker.state !== 'dead') walker.image.play(walker.animKey, true)
        }
      }
    }
    const onVisibilityChange = () => (document.hidden ? onHide() : onShow())
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pagehide', onHide)
    window.addEventListener('pageshow', onShow)
    if (document.hidden) onHide()
    this.unbindVisibility = () => {
      cancelAnimationFrame(wakeFrame)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pagehide', onHide)
      window.removeEventListener('pageshow', onShow)
    }

    const canvas = this.game.canvas
    canvas.setAttribute('aria-label', '前哨剖面，拖动查看，双指缩放。点击房间查看详情，拖动居民调配岗位。')
    canvas.style.cursor = 'grab'
    this.unbind = bindGestures(canvas, {
      personAt: (p) => (this.placing ? null : this.personAt(this.local(p))),
      pan: (dx, dy) => {
        this.offset.x += dx
        this.offset.y += dy
        this.project()
      },
      scale: (factor, before, after) => this.scaleAround(factor, before, after),
      tap: (p) => this.tap(this.local(p), false),
      hold: (p) => this.tap(this.local(p), true),
      carry: (id, p) => {
        this.carrying = { id, position: this.local(p) }
        this.dragOutline()
      },
      drop: async (id, p) => {
        const dropWorld = this.local(p)
        const room = this.roomAt(dropWorld)
        this.clearCarry()
        const prevRoomId = readState(this.control).residents.find((person) => person.id === id)?.roomId
        if (room && prevRoomId !== room.id) {
          const result = await dispatchAction(this.control, { type: 'assign', residentId: id, roomId: room.id })
          if (result.ok) this.spawnArrivalRipple(room)
        }
        this.sync()
      },
      heldResident: (id) => {
        this.clearCarry()
        this.control.open('resident', id)
      },
      cancelCarry: () => {
        this.clearCarry()
      },
    })
    const unbindScene = () => {
      if (!this.connected) return
      this.raidView.destroy()
      this.captions?.destroy()
      unregister()
      modeListener()
      this.environmentArt.destroy()
      this.actorRenderer.destroy()
      this.connected = false
      this.unbind?.()
      this.unbindVisibility?.()
    }
    this.events.once('shutdown', unbindScene)
    this.events.once('destroy', unbindScene)
    this.host.dataset.ready = 'true'
  }

  private clearCarry() {
    this.carrying = null
    this.outlines.clear()
    this.dragLayer?.setVisible(false)
  }

  private spawnArrivalRipple(room: PresentationRoom) {
    if (this.still || !this.connected) return
    const cx = (room.x + roomWidth(room) / 2) * TILE
    const cy = floorFootY(room.y)
    const ring = this.add.ellipse(cx, cy, 22, 7).setStrokeStyle(2, 0xbef2b4, 0.95)
    this.world.add(ring)
    this.tweens.add({
      targets: ring,
      scaleX: 2.1,
      scaleY: 2.0,
      alpha: 0,
      duration: 460,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    })
  }

  private local(p: Point): Point {
    return { x: (p.x - this.offset.x) / this.z, y: (p.y - this.offset.y) / this.z }
  }

  private screen(p: Point): Point {
    return { x: p.x * this.z + this.offset.x, y: p.y * this.z + this.offset.y }
  }

  resizeViewport(width: number, height: number) {
    if (!width || !height) return
    const changed = width !== this.viewport.width || height !== this.viewport.height
    this.viewport = { width, height }
    if (!this.connected) return
    const sx = this.scale.width / width
    const sy = this.scale.height / height
    if (this.sceneV2) this.chunks.clear()
    this.skyFill.setDisplaySize(width, height)
    this.foreground.setScale(sx, sy)
    this.backdropSource.setScale(sx, sy)
    this.backdropDirty = true
    if (changed) this.home()
  }

  home() {
    if (!this.connected) return
    if (this.bootSynced) this.sync()
    const { width: w, height: h } = this.viewport
    const rooms = readState(this.control).rooms
    const left = Math.min(...rooms.map((r) => r.x)) * TILE
    const right = Math.max(...rooms.map((r) => r.x + roomWidth(r))) * TILE
    const depth = (Math.max(...rooms.map((r) => r.y)) + 1) * FLOOR
    const occupiedHeight = depth > 2 * FLOOR ? 0.76 : h < 450 ? 0.6 : 0.66
    this.homeScale = clamp(Math.min((w * 0.85) / (right - left), (h * occupiedHeight) / depth), 0.1, 1.85)
    this.z = this.homeScale
    const spare = h - depth * this.z
    this.initialGround = Math.max(spare * 0.79, Math.min(spare - 5, ((w * 1.12) / 8) * 0.85))
    this.offset = { x: (w - (right + left) * this.z) / 2, y: this.initialGround }
    this.syncNext = 0
    this.project()
  }

  private project() {
    const { width: w, height: h } = this.viewport
    this.offset.x = clamp(
      this.offset.x,
      w * 0.23 - RULES.grid.endX * TILE * this.z,
      w * 0.77 - RULES.grid.minX * TILE * this.z
    )
    const bottom = Math.min(RULES.grid.floors, Math.max(...readState(this.control).rooms.map((r) => r.y + 3)))
    this.offset.y = clamp(this.offset.y, h * 0.32 - bottom * FLOOR * this.z, h * 0.84)
    const projection = [this.offset.x, this.offset.y, this.z, w, h].join('/')
    if (projection !== this.previousProjection) {
      this.previousProjection = projection
      this.cameraMovedAt = performance.now()
    }
    const { x: left, y: topWorld } = this.local({ x: 0, y: 0 })
    const { x: right, y: bottomWorld } = this.local({ x: w, y: h })
    this.visibleBounds = { left, right, top: topWorld, bottom: bottomWorld }
    gameAudio.view(left / TILE, topWorld / FLOOR, right / TILE, bottomWorld / FLOOR)
    this.world.setPosition(this.offset.x, this.offset.y).setScale(this.z)
    this.staticWorld.setPosition(this.offset.x, this.offset.y).setScale(this.z)
    this.backdropDirty = true
    const skyHeight = Math.max(
      (w * 1.12) / 8,
      this.initialGround * (0.93 + (0.07 * this.z) / this.homeScale) + 4
    )
    const drift = clamp((this.offset.x - w * 0.5) * 0.09, -w * 0.055, w * 0.055)
    this.sky.setPosition(w / 2 + drift, this.offset.y + 2).setDisplaySize(skyHeight * 8, skyHeight)
    const top = Math.max(0, this.offset.y)
    this.soil.setPosition(0, top).setSize(w, Math.max(1, h - top))
    const soilScale = this.z * 0.92
    this.soil.setTileScale(soilScale)
    this.soil.setTilePosition(-this.offset.x / soilScale, (top - this.offset.y) / soilScale)
    this.activeRooms = []
    for (const { view } of this.chambers.values()) {
      const { x, y } = this.screen(view.root)
      const visible = x + view.width * this.z >= 0 && x <= w && y + FLOOR * this.z >= 0 && y <= h
      if (visible) this.activeRooms.push(view)
      else if (this.sceneV2 && view.root.visible) view.releaseFirePool()
      view.root.setVisible(visible)
      view.interior.setVisible(visible)
    }
    const rooms = readState(this.control).rooms
    this.depthMarkers.forEach((marker, i) => {
      const y = this.offset.y + (i + 0.5) * FLOOR * this.z
      const overlaps = rooms.some(
        (r) =>
          r.y === i &&
          this.offset.x + r.x * TILE * this.z < 54 &&
          this.offset.x + (r.x + roomWidth(r)) * TILE * this.z > 4
      )
      marker.setPosition(8, y).setVisible(y > 12 && y < h - 12 && !overlaps)
    })
    this.debugNext = 0
  }

  private scaleAround(factor: number, from: Point, to: Point) {
    if (!this.connected) return
    const local = this.local(from)
    this.z = clamp(
      this.z * factor,
      Math.max(0.09, this.homeScale * 0.42),
      Math.max(2.5, this.homeScale * 2.75)
    )
    this.offset = { x: to.x - local.x * this.z, y: to.y - local.y * this.z }
    this.project()
  }

  zoom(factor: number) {
    const center = { x: this.viewport.width / 2, y: this.viewport.height / 2 }
    this.scaleAround(factor, center, center)
  }

  focus(id: string) {
    if (!this.connected) return
    if (this.bootSynced) this.sync()
    const st = readState(this.control)
    const person = st.residents.find((r) => r.id === id)
    const room =
      st.rooms.find((r) => r.id === (person?.roomId ?? (person?.hp === 0 ? this.people.get(id)?.home : id))) ??
      (person ? st.rooms.find((r) => r.kind === 'entrance') : undefined)
    if (!room) return
    this.z = Math.max(this.z, Math.min((this.viewport.width * 0.55) / (roomWidth(room) * TILE), 1))
    this.offset = {
      x: this.viewport.width * 0.5 - (room.x + roomWidth(room) / 2) * TILE * this.z,
      y: this.viewport.height * 0.5 - (room.y + 0.5) * FLOOR * this.z,
    }
    this.syncNext = 0
    this.project()
  }

  place(kind: PresentationKind | null) {
    this.placing = kind
    this.sitesKey = ''
    if (!this.connected) return
    this.sync()
    if (kind && this.sites.length) {
      const visible = this.sites.some((site) => {
        const p = this.screen({ x: (site.x + site.width / 2) * TILE, y: (site.y + 0.5) * FLOOR })
        return p.x > 30 && p.x < this.viewport.width - 30 && p.y > 24 && p.y < this.viewport.height - 24
      })
      if (!visible) {
        const site = this.sites[0]!
        this.offset = {
          x: this.viewport.width * 0.5 - (site.x + site.width / 2) * TILE * this.z,
          y: this.viewport.height * 0.55 - (site.y + 0.5) * FLOOR * this.z,
        }
        this.project()
      }
    }
  }

  private roomAt(p: Point) {
    return readState(this.control).rooms.find(
      (r) =>
        p.y >= r.y * FLOOR &&
        p.y < (r.y + 1) * FLOOR &&
        p.x >= r.x * TILE &&
        p.x < (r.x + roomWidth(r)) * TILE
    )
  }

  private personAt(p: Point): string | null {
    let nearest: string | null = null
    let best = Infinity
    for (const [id, { image }] of this.people) {
      if (!image.visible) continue
      const dx = Math.abs(p.x - image.x)
      const dy = Math.abs(p.y - (image.y - 23))
      if (dx < Math.max(15, 21 / this.z) && dy < Math.max(24, 22 / this.z) && dx + dy < best) {
        best = dx + dy
        nearest = id
      }
    }
    return nearest
  }

  private async tap(p: Point, held: boolean) {
    const site = this.closestSite(p)
    if (this.placing) {
      if (site) {
        const kind = this.placing
        const result = await dispatchAction(this.control, {
          type: 'build',
          kind: kind as Kind,
          x: site.x,
          y: site.y,
        })
        if (result.ok && this.placing === kind) placeRoomKind(this.control, null)
        this.sync()
      } else this.control.toast('请点选带有加号的可建位置')
      return
    }
    const room = this.roomAt(p)
    if (!room) {
      if (site) this.control.open('build')
      return
    }
    const chamber = this.chambers.get(room.id)?.view
    if (chamber?.badge.visible && !held) {
      const badgeX = room.x * TILE + chamber.width - 40
      const badgeY = room.y * FLOOR + chamber.badge.y
      if (
        Math.abs(p.x - badgeX) < Math.max(32, 23 / this.z) &&
        Math.abs(p.y - badgeY) < Math.max(19, 22 / this.z)
      ) {
        await dispatchAction(this.control, { type: 'collect', roomId: room.id })
        this.sync()
        return
      }
    }
    const personId = this.personAt(p)
    if (personId) this.control.open('resident', personId)
    else this.control.open('room', room.id)
  }

  private closestSite(p: Point) {
    return this.sites
      .filter(
        (s) =>
          p.x >= s.x * TILE && p.x < (s.x + s.width) * TILE && p.y >= s.y * FLOOR && p.y < (s.y + 1) * FLOOR
      )
      .sort(
        (a, b) => Math.abs(p.x - (a.x + a.width / 2) * TILE) - Math.abs(p.x - (b.x + b.width / 2) * TILE)
      )[0]
  }

  private updateDragBadge(text: string, tone: 'valid' | 'warn' | 'neutral', x: number, y: number) {
    const styleKey = tone + ':' + text
    if (this.dragBadgeStyleKey !== styleKey) {
      this.dragBadgeStyleKey = styleKey
      this.dragBadgeText.setText(text)
      const w = Math.max(48, Math.ceil(this.dragBadgeText.width) + 16)
      const hw = w / 2
      const fill = tone === 'valid' ? 0xcdf0be : tone === 'warn' ? 0xf2b3a2 : 0xe8deb9
      this.dragBadgeBg
        .clear()
        .fillStyle(0x13221d, 0.92)
        .fillRoundedRect(-hw - 1, -11, w + 2, 19, 5)
        .fillStyle(fill, 1)
        .fillRoundedRect(-hw, -12, w, 18, 5)
        .lineStyle(1, 0xfff8df, 0.85)
        .strokeRoundedRect(-hw + 0.5, -11.5, w - 1, 17, 4.5)
    }
    this.dragBadge.setPosition(x, y).setVisible(!!text)
  }

  private dragOutline() {
    const p = this.carrying?.position
    this.outlines.clear()
    if (!p || !this.carrying) {
      this.dragLayer?.setVisible(false)
      return
    }
    const st = readState(this.control)
    const resident = st.residents.find((r) => r.id === this.carrying!.id)
    const walker = this.people.get(this.carrying.id)
    if (!resident || !walker) {
      this.dragLayer?.setVisible(false)
      return
    }

    const v03 = isPopulationV03Enabled(st, this.adapter)
    const life = v03 ? queryLifeStatus(st, this.carrying.id, this.adapter) : null
    const room = this.roomAt(p)
    const originPos = walker.groundPos

    let tone: 'valid' | 'warn' | 'neutral' = 'neutral'
    let color = 0xf8e3a2
    let label = ''
    let targetSpot: Point | null = null

    if (v03 && life && !life.canAssign) {
      tone = 'warn'
      color = 0xe57a64
      label = resident.hp <= 0 ? '待复活 · 无法派岗' : '成长期 · 无需派岗'
    } else if (room) {
      const cap = Object.hasOwn(ROOM_TYPES, room.kind)
        ? workerCap(room as Room)
        : room.kind === 'lift'
          ? 0
          : 2 * room.size
      const staffed = st.residents.filter((person) => person.roomId === room.id && person.hp > 0).length
      const burning = this.hazardIds.has(room.id)
      const spec = roomSpec(room.kind)
      if (room.kind === 'lift' || cap <= 0) {
        tone = 'warn'
        color = 0xd9a97c
        label = '电梯井道 · 不可驻留'
      } else if (v03 && life && burning && !life.canRescue) {
        tone = 'warn'
        color = 0xe57a64
        label = spec.name + (st.raid?.roomId === room.id && st.raid.phase === 'combat' ? ' · 外袭禁入'
          : this.combatRoomIds.has(room.id) ? ' · 虫群禁入' : ' · 火情禁入')
      } else if (resident.roomId === room.id) {
        tone = 'neutral'
        color = 0xe8db9e
        label = spec.name + ' · 当前岗位'
      } else if (staffed >= cap) {
        tone = 'warn'
        color = 0xe57a64
        label = `${spec.name} · 已满员 (${staffed}/${cap})`
      } else {
        tone = 'valid'
        color = 0xaef0b2
        const tStat = roomTrainingStat(room.kind)
        const actionText = burning
          ? (this.combatRoomIds.has(room.id) ? '增援战斗' : '紧急灭火')
          : tStat
            ? `训练 ${tStat}`
            : spec.resource || room.kind === 'medbay'
              ? '派驻生产'
              : room.kind === 'quarters'
                ? '入住休息'
                : '门岗值守'
        label = `${spec.name} · ${actionText} (${staffed + 1}/${cap})`
        const previewSlot = staffed
        const unit = Math.min(room.size - 1, Math.floor(previewSlot / 2))
        const slotInUnit = previewSlot % 2
        const stationX = room.kind === 'entrance' && st.version >= 6
          ? gateStationX(room.x * TILE, roomWidth(room) * TILE, staffed, cap)
          : isTrainingRoomKind(room.kind) || spec.resource || room.kind === 'medbay' || room.kind === 'entrance'
            ? room.x * TILE + unit * 2 * TILE + (slotInUnit === 0 ? 64 : 176)
            : room.x * TILE + 36 + ((roomWidth(room) * TILE - 72) * (previewSlot + 0.5)) / Math.max(1, staffed + 1)
        targetSpot = { x: stationX, y: floorFootY(room.y) }
      }

      this.outlines
        .fillStyle(color, tone === 'valid' ? 0.11 : 0.07)
        .fillRoundedRect(room.x * TILE + 3, room.y * FLOOR + 3, roomWidth(room) * TILE - 6, FLOOR - 6, 4)
        .lineStyle(3, color, 0.95)
        .strokeRoundedRect(room.x * TILE + 3, room.y * FLOOR + 3, roomWidth(room) * TILE - 6, FLOOR - 6, 4)
    }

    // Origin footprint ring & dashed command tether from resident's grounded location
    this.outlines.lineStyle(1.6, color, 0.65).strokeEllipse(originPos.x, originPos.y + 1, 24, 6)
    const dest = targetSpot ?? { x: p.x, y: p.y + 9 }
    const total = Math.hypot(dest.x - originPos.x, dest.y - originPos.y)
    if (total > 16) {
      const steps = Math.min(24, Math.max(3, Math.floor(total / 14)))
      this.outlines.lineStyle(1.8, color, 0.72)
      for (let i = 0; i < steps; i += 2) {
        const u0 = i / steps
        const u1 = Math.min(1, (i + 1) / steps)
        this.outlines.lineBetween(
          originPos.x + (dest.x - originPos.x) * u0,
          originPos.y - 16 + (dest.y - originPos.y) * u0,
          originPos.x + (dest.x - originPos.x) * u1,
          originPos.y - 16 + (dest.y - originPos.y) * u1
        )
      }
    }
    if (targetSpot) {
      this.outlines
        .fillStyle(color, 0.25)
        .fillEllipse(targetSpot.x, targetSpot.y + 1, 28, 8)
        .lineStyle(2, color, 0.95)
        .strokeEllipse(targetSpot.x, targetSpot.y + 1, 28, 8)
    } else {
      this.outlines.lineStyle(2, color, 0.9).strokeEllipse(p.x, p.y + 16, 36, 10)
    }

    // Tactile floating ghost under pointer while grounded resident remains cleanly at origin
    this.dragLayer.setVisible(true)
    this.dragGhost.look = walker.image.look
    this.dragGhost.select(walker.image.pose)
    this.dragGhost.setTexture(walker.image.texture.key, walker.image.frame.name)
    this.dragGhost.setFlipX(p.x < originPos.x - 4 ? true : p.x > originPos.x + 4 ? false : walker.lastFlip)
    this.dragGhost.setPosition(p.x, p.y + 9)
    this.dragWeapon.setVisible(Boolean(walker.weapon?.visible))
    if (walker.weapon) {
      if (this.dragWeapon.texture !== walker.weapon.texture) this.dragWeapon.setTexture(walker.weapon.texture.key)
      followWeapon(this.dragWeapon, this.dragGhost)
    }
    this.dragGhostShadow.setPosition(p.x, p.y + 15)
    this.updateDragBadge(label, tone, p.x, p.y - 46)
  }

  private showWalkerTag(
    walker: Walker,
    text: string,
    tone: 'gold' | 'birth' | 'muted' | 'pair',
    x: number,
    y: number
  ) {
    if (!walker.readyTag) {
      const tag = this.add.container(0, 0).setVisible(false)
      const bg = this.add.graphics()
      const label = lettering(this, 0, -3, text, 10, '#22332b').setOrigin(0.5)
      tag.add([bg, label])
      this.residents.add(tag)
      walker.readyTag = tag
      walker.readyBg = bg
      walker.readyLabel = label
    }
    const styleKey = tone + ':' + text
    if (walker.readyStyleKey !== styleKey) {
      walker.readyStyleKey = styleKey
      walker.readyLabel!.setText(text)
      const w = Math.max(32, Math.ceil(walker.readyLabel!.width) + 12)
      const hw = w / 2
      const fill =
        tone === 'birth'
          ? 0xf5d487
          : tone === 'muted'
            ? 0xe3baa0
            : tone === 'pair'
              ? 0xf0bcc3
              : 0xf2c86e
      const bg = walker.readyBg!.clear()
      bg.fillStyle(0x162621, 0.9)
        .fillRoundedRect(-hw - 1, -10, w + 2, 17, 5)
        .fillTriangle(-3, 7, 3, 7, 0, 11)
      bg.fillStyle(fill, 1)
        .fillRoundedRect(-hw, -11, w, 16, 5)
        .fillTriangle(-3, 5, 3, 5, 0, 9)
      bg.lineStyle(1, 0xfff5d8, 0.85).strokeRoundedRect(-hw + 0.5, -10.5, w - 1, 15, 4.5)
    }
    walker.readyTag.setPosition(x, y).setVisible(true)
  }

  private computeWorkstation(
    st: PresentationState,
    room: PresentationRoom,
    people: PresentationResident[],
    person: PresentationResident,
    index: number,
    v03: boolean
  ): Workstation {
    const left = room.x * TILE
    const w = roomWidth(room) * TILE
    const y = floorFootY(room.y) + (index % 2) * 2
    const powered = !this.cut.has(room.id)
    const burning = this.hazardIds.has(room.id)
    const life = v03 ? queryLifeStatus(st, person.id, this.adapter) : null
    const isChild = life?.phase === 'child'
    const isMaternity = life?.phase === 'pregnant' || life?.phase === 'birthReady'
    const isPairing = life?.phase === 'pairing' && room.kind === 'quarters'
    const inTrainingRoom = isTrainingRoomKind(room.kind)
    const tv = inTrainingRoom ? queryTrainingStatus(st, person.id, this.adapter) : null
    const trainingActive = inTrainingRoom && powered && !burning && tv?.status === 'active'
    const trainingReady = inTrainingRoom && !burning && tv?.status === 'ready'
    const spec = roomSpec(room.kind)

    if (st.version >= 6 && !person.roomId && room.kind === 'entrance') {
      return { x: left + 13 + (index % 3) * 8, y: y + 6, flip: false, slot: index % 2 }
    }
    if (burning && (isChild || isMaternity)) {
      return {
        x: isChild ? left + 24 + (index % 2) * 14 : left + w - 26 - (index % 2) * 14,
        y,
        flip: !isChild,
        slot: index % 2,
      }
    }
    if (this.combatRoomIds.has(room.id)) {
      const x = left + 24 + ((w * .48 - 28) * (index + .5)) / people.length
      return { x, y, flip: false, slot: index % 2 }
    }
    if (burning) {
      const x = left + 38 + ((w - 76) * (index + 0.5)) / Math.max(1, people.length)
      return { x, y, flip: x > left + w * 0.52, slot: index % 2 }
    }
    if (isPairing && powered) {
      const pairIdx = (st.pairs ?? []).findIndex(
        (pr) => pr.motherId === person.id || pr.fatherId === person.id
      )
      const centerOffset = ((Math.max(0, pairIdx) + 0.5) * (w - 80)) / Math.max(1, (st.pairs ?? []).length)
      const centerX = left + 40 + centerOffset
      const isMotherSide = person.sex === 'female' || index % 2 === 0
      return {
        x: centerX + (isMotherSide ? -15 : 15),
        y,
        flip: !isMotherSide,
        slot: isMotherSide ? 0 : 1,
      }
    }
    if (trainingActive || trainingReady) {
      const unit = Math.min(room.size - 1, Math.floor(index / 2))
      const slot = index % 2
      return {
        x: left + unit * 2 * TILE + (slot === 0 ? 58 : 178),
        y,
        flip: slot === 1,
        slot,
      }
    }
    if (room.kind === 'entrance' && st.version >= 6) {
      const slot = people.slice(0, index).filter(p => p.hp > 0 && p.roomId === room.id).length
      return { x: gateStationX(left, w, slot, workerCap(room as Room)), y, flip: false, slot: slot % 2 }
    }
    if (spec.resource !== null || room.kind === 'medbay' || room.kind === 'entrance') {
      const unit = Math.min(room.size - 1, Math.floor(index / 2))
      const slot = index % 2
      return {
        x: left + unit * 2 * TILE + (slot === 0 ? 66 : 174),
        y,
        flip: slot === 1,
        slot,
      }
    }
    return {
      x: left + 26 + ((w - 52) * (index + 0.5)) / Math.max(1, people.length),
      y,
      flip: index % 2 === 1,
      slot: index % 2,
    }
  }

  private sync() {
    const st = readState(this.control)
    this.lastReconciled = st
    this.raidView.sync(st, this.animClock)
    this.environmentArt.sync(st)
    let changedRooms = false
    const existing = new Set(st.rooms.map((r) => r.id))
    for (const [id, item] of this.chambers) {
      if (!existing.has(id)) {
        changedRooms = true
        this.chunks.detach(item.view)
        item.view.dispose()
        this.chambers.delete(id)
        this.backdropDirty = true
      }
    }
    this.floorById = new Map(st.rooms.map((room) => [room.id, room]))
    this.cut = queryUnpoweredRooms(st, this.adapter)
    const incidentByRoom = new Map(st.incidents.map((inc) => [inc.roomId, inc]))
    this.hazardIds = new Set(incidentByRoom.keys())
    const medical = st.medical ? medicalStorage({ rooms: st.rooms as Room[], medical: st.medical }) : null
    const medicalSpace = medical ? medical.capacity - medical.kits : 0
    this.combatRoomIds = new Set(st.incidents.filter(i => i.type === 'infestation').map(i => i.roomId))
    const raidRoom = st.raid?.phase === 'combat' ? st.raid.roomId : null
    if (raidRoom) {
      this.hazardIds.add(raidRoom)
      this.combatRoomIds.add(raidRoom)
    }
    for (const room of st.rooms) {
      const key = [room.kind, room.x, room.y, room.level, room.size].join('.')
      let entry = this.chambers.get(room.id)
      if (!entry || entry.key !== key) {
        if (entry) {
          this.chunks.detach(entry.view)
          entry.view.dispose()
        }
        entry = { key, view: new Chamber(this, room, this.environmentArt, this.captions) }
        changedRooms = true
        this.chunks.attach(entry.view)
        this.interiors.add(entry.view.interior)
        this.rooms.add(entry.view.root)
        this.chambers.set(room.id, entry)
        this.backdropDirty = true
      }
      const incident = incidentByRoom.get(room.id)
      const trainingActive =
        isTrainingRoomKind(room.kind) &&
        st.residents.some(
          (p) => p.roomId === room.id && queryTrainingStatus(st, p.id, this.adapter)?.status === 'active'
        )
      const fighting = incident?.type === 'infestation' && st.residents.some(p =>
        p.roomId === room.id && p.hp > 0 && p.adultAt == null && !p.pregnancy)
      const lightingChanged = entry.view.status(room, !this.cut.has(room.id), incident, trainingActive,
        fighting, this.animClock, this.still, medicalSpace, this.sceneV2, room.id === raidRoom)
      if (this.sceneV2 && !entry.view.root.visible) entry.view.stepTimers(0, true)
      if (entry.view.refreshArt() || lightingChanged) {
        this.chunks.invalidate(entry.view)
        this.backdropDirty = true
      }
    }
    this.syncPeople(st)
    if (this.carrying) this.dragOutline()

    const peak = queryPopulationStatus(st, this.adapter).peak
    const key =
      this.placing +
      '|' +
      peak +
      '|' +
      st.rooms.map((r) => r.id + ':' + r.x + ':' + r.y + ':' + r.size + ':' + r.level).join('/') +
      '|' +
      Math.floor(st.resources.credits) +
      '|' +
      st.incidents.map((i) => i.roomId).join(',') +
      '|' + (st.raid?.phase === 'moving' || st.raid?.phase === 'combat' ? st.raid.roomId : '')
    if (key !== this.sitesKey) {
      this.sitesKey = key
      this.drawSites(st)
      this.project()
    } else if (changedRooms) this.project()
    this.environmentArt.trim()
    this.bootSynced = true
  }

  private drawSites(st: PresentationState) {
    const g = this.sitesLayer.clear()
    const kind = this.placing ?? 'quarters'
    const width = kind === 'lift' ? 1 : 2
    const sites: Site[] = []
    const minX = Math.min(...st.rooms.map((r) => r.x)) - width
    const maxX = Math.max(...st.rooms.map((r) => r.x + roomWidth(r)))
    const bottom = Math.max(...st.rooms.map((r) => r.y)) + 1
    // The collapsed construction hint only considers B02. Query identical model rules on that floor.
    const onlyHint = this.sceneV2 && !this.placing
    for (let y = onlyHint ? 1 : 0; y <= (onlyHint ? Math.min(1, bottom) : bottom); y++) {
      for (let x = minX; x <= maxX; x++) {
        if (queryCanBuild(st, kind, x, y, this.adapter)) sites.push({ x, y, width })
      }
    }
    this.sites = this.placing
      ? sites
      : sites
          .filter((s) => s.y === 1)
          .sort((a, b) => Math.abs(a.x + 4) - Math.abs(b.x + 4))
          .slice(0, 1)
    for (const s of this.sites) {
      const x = s.x * TILE + 6,
        y = s.y * FLOOR + 5,
        w = s.width * TILE - 12,
        h = FLOOR - 10
      const tint = this.placing ? 0xb4e6ba : 0xb1c8ac
      g.fillStyle(0x71927d, this.placing ? 0.16 : 0.06).fillRoundedRect(x, y, w, h, 5)
      g.lineStyle(1.4, tint, this.placing ? 0.74 : 0.32)
      const dash = 8,
        gap = 7
      for (let d = 0; d < w; d += dash + gap) {
        g.lineBetween(x + d, y, x + Math.min(d + dash, w), y)
        g.lineBetween(x + d, y + h, x + Math.min(d + dash, w), y + h)
      }
      for (let d = 0; d < h; d += dash + gap) {
        g.lineBetween(x, y + d, x, y + Math.min(d + dash, h))
        g.lineBetween(x + w, y + d, x + w, y + Math.min(d + dash, h))
      }
      const cx = x + w / 2,
        cy = y + h / 2
      g.fillStyle(0x20342d, 0.8).fillCircle(cx, cy, 15)
      g.lineStyle(1.5, tint, 0.6).strokeCircle(cx, cy, 15)
      g.lineStyle(2.5, tint, 0.95)
        .lineBetween(cx - 6, cy, cx + 6, cy)
        .lineBetween(cx, cy - 6, cx, cy + 6)
    }
  }

  private syncPeople(st: PresentationState) {
    const prevCount = this.people.size
    const ids = new Set(st.residents.map((r) => r.id))
    for (const [id, walker] of this.people) {
      if (!ids.has(id)) {
        if (this.carrying?.id === id) this.clearCarry()
        walker.weapon?.destroy()
        walker.image.destroy()
        walker.shadow.destroy()
        walker.readyTag?.destroy()
        this.people.delete(id)
      }
    }

    const weapons = new Map<string, ItemKind>()
    const outfits = new Map<string, ItemKind>()
    for (const item of st.items ?? []) {
      if (!item.holderId) continue
      const slot = ITEM_TYPES[item.kind].slot === 'weapon' ? weapons : outfits
      slot.set(item.holderId, item.kind)
    }
    this.duties.clear()
    this.roster.clear()
    const entrance = st.rooms.find((r) => r.kind === 'entrance')
    for (const p of st.residents) {
      // A casualty stays where the committed loss was observed. On a fresh load the
      // unassigned resident appears at the entrance, where the profile still opens.
      const previous = this.people.get(p.id)
      const casualtyRoom = p.hp === 0 && previous && this.floorById.has(previous.home) ? previous.home : null
      const roomId = p.roomId ?? casualtyRoom ?? entrance?.id
      if (!roomId) continue
      const roster = this.roster.get(roomId) ?? []
      roster.push(p)
      this.roster.set(roomId, roster)
    }

    const v03 = isPopulationV03Enabled(st, this.adapter)
    const singleNewArrival = this.bootSynced && st.residents.length - prevCount === 1

    for (const [roomId, people] of this.roster) {
      const targetRoom = this.floorById.get(roomId)
      if (!targetRoom) continue
      people.forEach((p, index) => {
        const station = this.computeWorkstation(st, targetRoom, people, p, index, v03)
        if (this.sceneV2) {
          this.duties.set(p.id, { station,
            life: v03 ? queryLifeStatus(st, p.id, this.adapter) : null,
            training: isTrainingRoomKind(targetRoom.kind) ? queryTrainingStatus(st, p.id, this.adapter) : null })
        }
        const skinIndex = queryPortraitIndex(p, this.adapter)
        const animTexture = 'person' + skinIndex + '-anim'
        let walker = this.people.get(p.id)
        if (!walker) {
          const spawnAtDoor =
            singleNewArrival && !this.still && p.roomId === null && targetRoom.kind === 'entrance'
          const startPos: Point = spawnAtDoor
            ? { x: targetRoom.x * TILE + 22, y: floorFootY(targetRoom.y) }
            : { x: station.x, y: station.y }
          const initialRoute = spawnAtDoor
            ? planResidentRoute(
                st.rooms as Room[],
                targetRoom as Room,
                targetRoom as Room,
                startPos,
                { x: station.x, y: station.y }
              )
            : []
          const image = this.add.existing(new ResidentSprite(this, startPos.x, startPos.y, animTexture, 'idle:0',
            this.actorRenderer, this.artDensity))
            .setOrigin(0.5, 1)
            .setScale(this.spriteScale)
          const shadow = this.add.image(startPos.x, startPos.y + 1, 'fx', 'shadow').setDisplaySize(24, 7).setAlpha(0.72)
          this.residents.add([shadow, image])
          let hash = 0
          for (const char of p.id) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0
          walker = {
            image,
            shadow,
            phase: ((hash % 353) / 353) * Math.PI * 2,
            stagger: hash % 8,
            timeScale: 0.91 + ((hash % 19) / 18) * 0.18,
            skinIndex,
            home: roomId,
            groundPos: { x: startPos.x, y: startPos.y },
            baseStation: { x: station.x, y: station.y },
            routePlan: initialRoute,
            routeStartedAt: this.animClock,
            stationedAt: this.animClock - 600,
            activeLiftCol: null,
            state: initialRoute.length ? 'walk' : 'idle',
            animKey: '',
            hp: p.hp, lastHit: -Infinity, recoveredUntil: 0, revived: false,
            lastX: startPos.x,
            lastFlip: station.flip,
          }
          this.people.set(p.id, walker)
        }

        if (p.hp < walker.hp && this.combatRoomIds.has(roomId)) walker.lastHit = this.animClock
        if (p.hp > walker.hp && (walker.hp === 0 || p.hp - walker.hp > 1)) {
          walker.revived = walker.hp === 0
          walker.recoveredUntil = performance.now() + 1200
        }
        walker.hp = p.hp
        const weapon = weapons.get(p.id)
        walker.image.look = {skin: skinIndex, outfit: outfits.get(p.id), weapon}
        if (weapon && !walker.weapon) {
          walker.weapon = this.add.image(walker.image.x, walker.image.y, weapon, 'stowed').setOrigin(0.5, 1)
          this.residents.addAt(walker.weapon, this.residents.getIndex(walker.image) + 1)
        } else if (walker.weapon && !weapon) {
          walker.weapon.destroy()
          walker.weapon = undefined
        } else if (weapon && walker.weapon && walker.weapon.texture.key !== weapon) {
          walker.weapon.setTexture(weapon, 'stowed')
        }

        if (p.hp === 0) {
          walker.routePlan = []
          walker.activeLiftCol = null
          return
        }
        if (walker.home !== roomId) {
          const origin =
            this.roomAt({ x: walker.groundPos.x, y: walker.groundPos.y - 8 }) ??
            this.floorById.get(walker.home)
          walker.routePlan = this.still
            ? []
            : planResidentRoute(
                st.rooms as Room[],
                origin as Room | undefined,
                targetRoom as Room,
                walker.groundPos,
                { x: station.x, y: station.y },
                walker.activeLiftCol
              )
          walker.home = roomId
          walker.baseStation = { x: station.x, y: station.y }
          walker.routeStartedAt = this.animClock
          if (!walker.routePlan.length) {
            walker.groundPos = { x: station.x, y: station.y }
            walker.stationedAt = this.animClock
          }
        } else if (walker.routePlan.length > 0) {
          walker.baseStation = { x: station.x, y: station.y }
          updateRouteEndpoint(walker.routePlan, { x: station.x, y: station.y }, targetRoom.y)
        } else {
          const shift = Math.hypot(station.x - walker.baseStation.x, station.y - walker.baseStation.y)
          walker.baseStation = { x: station.x, y: station.y }
          if (!this.still && shift > 8) {
            walker.routePlan = planResidentRoute(
              st.rooms as Room[],
              targetRoom as Room,
              targetRoom as Room,
              walker.groundPos,
              { x: station.x, y: station.y }
            )
            walker.routeStartedAt = this.animClock
          }
        }
      })
    }
  }

  private applyWalkerClip(walker: Walker, skinIndex: number, clip: AnimClipName, speedScale = 1) {
    const nextAnimKey = `person${skinIndex}:${clip}`
    walker.skinIndex = skinIndex
    if (this.still) {
      if (walker.animKey !== nextAnimKey) {
        const anim = this.anims.get(nextAnimKey)
        const first = clip === 'down' ? anim?.frames.at(-1) : anim?.frames[0]
        if (first) walker.image.setTexture(first.textureKey, first.textureFrame)
        walker.image.anims.stop()
        walker.animKey = nextAnimKey
      }
      return
    }
    walker.image.anims.timeScale = walker.timeScale * speedScale
    if (walker.animKey !== nextAnimKey) {
      const anim = this.anims.get(nextAnimKey)
      const startFrame = clip !== 'down' && clip !== 'hit' && anim && anim.frames.length > 0 ? walker.stagger % anim.frames.length : 0
      walker.image.play({ key: nextAnimKey, startFrame })
      walker.animKey = nextAnimKey
    } else if (walker.image.anims.isPaused) {
      walker.image.anims.resume()
    } else if (!walker.image.anims.isPlaying && clip !== 'down') {
      walker.image.play(nextAnimKey, true)
    }
  }

  private resolveStationDutyClip(room: PresentationRoom, isMaternity: boolean, fullBatch: boolean, subPhase: number): AnimClipName {
    if (isMaternity) {
      if (room.kind === 'power' || room.kind === 'diner' || room.kind === 'water') {
        return fullBatch && subPhase > 0.62 ? 'preg-idle' : 'preg-work'
      }
      return 'preg-idle'
    }
    if (room.kind === 'medbay') return fullBatch ? 'idle' : 'work'
    if (room.kind === 'power') return fullBatch && subPhase > 0.65 ? 'idle' : 'work'
    if (room.kind === 'diner') return fullBatch && subPhase > 0.65 ? 'idle' : 'work-diner'
    if (room.kind === 'water') return fullBatch && subPhase > 0.65 ? 'idle' : 'work-water'
    if (room.kind === 'entrance') return subPhase > 0.72 ? 'idle' : 'guard'
    return 'idle'
  }

  private drawElevatorCab(x: number, y: number) {
    const g = this.liftCabs
    g.lineStyle(1.2, 0x8b988e, 0.7)
      .lineBetween(x - 6, y - 54, x - 6, y - 43)
      .lineBetween(x + 6, y - 54, x + 6, y - 43)
    g.fillStyle(0x1f302b, 0.92)
      .fillRoundedRect(x - 19, y - 43, 38, 45, 3)
      .fillStyle(0xf6df9b, 0.22)
      .fillRect(x - 16, y - 39, 32, 37)
      .fillStyle(0xffeba8, 0.92)
      .fillRect(x - 13, y - 41, 26, 2.3)
      .fillStyle(0xc7ad77, 0.95)
      .fillRect(x - 18, y - 1, 36, 2.8)
    g.lineStyle(1.8, 0xd1b375, 0.94).strokeRoundedRect(x - 19, y - 43, 38, 45, 3)
  }

  private animatePeople(t: number) {
    const st = readState(this.control)
    const v03 = isPopulationV03Enabled(st, this.adapter)
    const { width: viewW, height: viewH } = this.viewport

    this.liftCabs.clear()
    this.combatMarks.clear()
    const liftStates = new Map<string, { open: boolean; active: boolean; dir: -1 | 0 | 1 }>()
    const markLift = (roomId: string | undefined, open: boolean, active: boolean, dir: -1 | 0 | 1) => {
      if (!roomId) return
      const cur = liftStates.get(roomId) ?? { open: false, active: false, dir: 0 as -1 | 0 | 1 }
      if (open) cur.open = true
      if (active) cur.active = true
      if (dir !== 0) cur.dir = dir
      liftStates.set(roomId, cur)
    }

    for (const [id, people] of this.roster) {
      const room = this.floorById.get(id)
      if (!room) continue
      const spec = roomSpec(room.kind)
      const powered = !this.cut.has(id)
      const burning = this.hazardIds.has(id)
      const inTrainingRoom = isTrainingRoomKind(room.kind)
      const roomStat = roomTrainingStat(room.kind)

      people.forEach((person, index) => {
        const walker = this.people.get(person.id)!
        const duty = this.duties.get(person.id)
        if (duty && !walker.routePlan.length && this.carrying?.id !== person.id) {
          // Include patrol excursions and the full hit/weapon/tag extents at this zoom.
          const foot = person.hp === 0 ? walker.groundPos : duty.station
          const bounds = this.visibleBounds
          const pad = 90 / this.z + 32
          if (foot.x < bounds.left - pad || foot.x > bounds.right + pad ||
              foot.y < bounds.top - pad || foot.y > bounds.bottom + pad) {
            walker.image.setVisible(false)
            walker.shadow.setVisible(false)
            walker.weapon?.setVisible(false)
            walker.readyTag?.setVisible(false)
            if (walker.image.anims.isPlaying) walker.image.anims.pause()
            return
          }
        }
        const station = duty?.station ?? this.computeWorkstation(st, room, people, person, index, v03)
        const skinIndex = queryPortraitIndex(person, this.adapter)
        const life = duty ? duty.life : v03 ? queryLifeStatus(st, person.id, this.adapter) : null
        const isChild = life?.phase === 'child'
        const isMaternity = life?.phase === 'pregnant' || life?.phase === 'birthReady'
        const isPairing = life?.phase === 'pairing' && room.kind === 'quarters'

        const tv = duty ? duty.training : inTrainingRoom ? queryTrainingStatus(st, person.id, this.adapter) : null
        const tStat = tv?.stat ?? roomStat ?? 'S'
        const trainingActive = inTrainingRoom && powered && !burning && tv?.status === 'active'
        const trainingReady = inTrainingRoom && !burning && tv?.status === 'ready'

        let x = station.x
        let y = station.y
        let flip = station.flip
        let inTransit = false
        let depthScale = this.spriteScale
        let speedScale = 1
        let visualState: ResidentVisualState = 'idle'
        let clip: AnimClipName = 'idle'

        if (walker.routePlan.length > 0) {
          const sample = sampleResidentRoute(walker.routePlan, t - walker.routeStartedAt)
          if (sample) {
            x = sample.x
            y = sample.y
            inTransit = true
            visualState = sample.kind
            if (sample.kind === 'walk') {
              walker.activeLiftCol = null
              if (Math.abs(sample.dx) > 0.2) flip = sample.dx < 0
              else flip = walker.lastFlip
              clip = isChild ? 'child-walk' : isMaternity ? 'preg-walk' : 'walk'
            } else if (sample.kind === 'lift-enter') {
              walker.activeLiftCol = sample.liftCol ?? null
              markLift(sample.liftRoomId, true, true, 0)
              depthScale = this.spriteScale - (this.spriteScale - this.cabScale) * sample.progress
              flip = false
              clip = isChild ? 'child-idle' : isMaternity ? 'preg-idle' : 'idle'
            } else if (sample.kind === 'lift-ride') {
              walker.activeLiftCol = sample.liftCol ?? null
              const dir: -1 | 0 | 1 = sample.dy < 0 ? -1 : sample.dy > 0 ? 1 : 0
              for (const shaftId of sample.shaftRoomIds ?? []) markLift(shaftId, false, true, dir)
              if (sample.progress > 0.82) markLift(sample.liftRoomId, true, true, dir)
              depthScale = this.cabScale
              flip = false
              clip = isChild ? 'child-idle' : isMaternity ? 'preg-idle' : 'idle'
            } else {
              walker.activeLiftCol = sample.liftCol ?? null
              markLift(sample.liftRoomId, true, true, 0)
              depthScale = this.cabScale + (this.spriteScale - this.cabScale) * sample.progress
              flip = false
              clip = isChild ? 'child-idle' : isMaternity ? 'preg-idle' : 'idle'
            }
          } else {
            walker.routePlan = []
            walker.activeLiftCol = null
            walker.stationedAt = t
          }
        } else {
          walker.activeLiftCol = null
        }

        if (!inTransit) {
          const stationedMs = Math.max(0, t - walker.stationedAt)
          const waitingAtGate = st.version >= 6 && !person.roomId && room.kind === 'entrance'
          const allowMicroPatrol =
            !this.still && person.hp > 0 && !waitingAtGate &&
            stationedMs > 4_500 &&
            !burning &&
            !trainingActive &&
            !trainingReady &&
            !(isPairing && powered) &&
            room.kind !== 'lift'

          let patrolling = false
          const subCycle = ((stationedMs - 4_500) * 0.000056 * walker.timeScale + walker.phase / (Math.PI * 2)) % 1

          if (allowMicroPatrol) {
            const isDutyRoom = powered && (spec.resource !== null || room.kind === 'medbay' || room.kind === 'entrance')
            const span = isDutyRoom ? (station.slot === 0 ? 24 : -24) : station.slot === 0 ? 20 : -20
            if (isDutyRoom) {
              if (subCycle >= 0.42 && subCycle < 0.50) {
                const u = (subCycle - 0.42) / 0.08
                x += span * u
                flip = span < 0
                patrolling = true
                speedScale = 0.78
              } else if (subCycle >= 0.50 && subCycle < 0.92) {
                x += span
                flip = !station.flip
              } else if (subCycle >= 0.92) {
                const u = (subCycle - 0.92) / 0.08
                x += span * (1 - u)
                flip = span > 0
                patrolling = true
                speedScale = 0.78
              }
            } else {
              if (subCycle >= 0.68 && subCycle < 0.78) {
                const u = (subCycle - 0.68) / 0.10
                x += span * u
                flip = span < 0
                patrolling = true
                speedScale = 0.76
              } else if (subCycle >= 0.78 && subCycle < 0.90) {
                x += span
                flip = !station.flip
              } else if (subCycle >= 0.90) {
                const u = (subCycle - 0.90) / 0.10
                x += span * (1 - u)
                flip = span > 0
                patrolling = true
                speedScale = 0.76
              }
            }
          }

          if (person.hp === 0) {
            visualState = 'dead'
            clip = 'down'
            x = walker.groundPos.x
            y = walker.groundPos.y
            flip = walker.lastFlip
          } else if (waitingAtGate) {
            visualState = 'idle'
            clip = isChild ? 'child-idle' : isMaternity ? 'preg-idle' : 'idle'
          } else if (burning) {
            if (isChild) {
              visualState = 'evade'
              clip = 'child-evade'
            } else if (isMaternity) {
              visualState = 'evade'
              clip = 'preg-evade'
            } else if (this.combatRoomIds.has(id)) {
              const hit = !this.still && t - walker.lastHit < 340
              visualState = hit ? 'hit' : 'combat'
              clip = hit ? 'hit' : walker.weapon ? 'aim' : 'strike'
            } else {
              visualState = 'firefight'
              clip = 'firefight'
            }
          } else if (isChild) {
            visualState = patrolling ? 'walk' : 'idle'
            clip = patrolling ? 'child-walk' : 'child-idle'
          } else if (isPairing && powered) {
            visualState = 'pair'
            clip = 'pair'
          } else if (trainingActive) {
            visualState = 'train'
            clip = `train-${tStat}` as AnimClipName
          } else if (trainingReady) {
            visualState = 'idle'
            clip = isMaternity ? 'preg-idle' : 'idle'
          } else if (patrolling) {
            visualState = 'walk'
            clip = isMaternity ? 'preg-walk' : 'walk'
          } else if (powered && (spec.resource !== null || room.kind === 'medbay' || room.kind === 'entrance')) {
            const dutyClip = this.resolveStationDutyClip(
              room,
              isMaternity,
              room.progress >= 1,
              allowMicroPatrol ? subCycle : 0.2
            )
            visualState = dutyClip === 'idle' || dutyClip === 'preg-idle' ? 'idle' : 'work'
            clip = dutyClip
          } else {
            visualState = 'idle'
            clip = isMaternity ? 'preg-idle' : 'idle'
          }
        }

        walker.groundPos = { x, y }
        walker.state = visualState

        const screenPos = this.screen({ x, y })
        const onScreen =
          (screenPos.x >= -64 &&
            screenPos.x <= viewW + 64 &&
            screenPos.y >= -40 &&
            screenPos.y <= viewH + 84) ||
          this.carrying?.id === person.id

        const v2Actors = featureEnabled('actors')
        const protectedBody = isChild || isMaternity
        walker.image.select(v2Actors && !protectedBody
          ? actorAction(clip, visualState.startsWith('lift-'), room.kind === 'medbay', walker.image.look.weapon)
          : null)
        walker.weapon?.setVisible(onScreen && visualState !== 'dead' && !walker.image.modular &&
          !(v2Actors && protectedBody))
        walker.image.setVisible(onScreen)
        walker.shadow.setVisible(onScreen && visualState !== 'lift-ride')
        if (!onScreen) {
          if (walker.image.anims.isPlaying) walker.image.anims.pause()
          walker.readyTag?.setVisible(false)
          return
        }

        if (visualState === 'lift-ride') {
          this.drawElevatorCab(x, y)
        }

        this.applyWalkerClip(walker, skinIndex, clip, speedScale)
        const breath =
          this.still || visualState === 'walk' || visualState === 'lift-ride' || visualState === 'dead'
            ? 0
            : Math.sin(t * 0.0026 * walker.timeScale + walker.phase) * 0.016
        walker.image
          .setPosition(x, y)
          .setFlipX(flip)
          .setScale(depthScale * (1 - breath * 0.45), depthScale * (1 + breath))
          .setAlpha(this.carrying?.id === person.id ? 0.56 : 1)
        if (walker.weapon?.visible) followWeapon(walker.weapon, walker.image)
        if (visualState === 'combat' || visualState === 'hit') {
          const bar = this.combatMarks
          bar.fillStyle(0x22332c, .94).fillRect(x-13, y-56, 26, 4)
          bar.fillStyle(0x9dd9b0).fillRect(x-12, y-55, 24 * person.hp / maxHP(person as Resident), 2)
          if (!this.still && clip === 'aim' && walker.image.frame.name === 'aim:2') {
            const muzzle = x + (walker.weapon?.texture.key === 'signalPistol' ? 20 : 24)
            const tint = walker.weapon?.texture.key === 'arcCarbine' ? 0xb8e9da : 0xffdb98
            bar.fillStyle(tint, .96).fillTriangle(muzzle, y-32, muzzle+10, y-35, muzzle+2, y-29)
            bar.lineStyle(1.1, tint, .76).lineBetween(muzzle+12, y-33, muzzle+22, y-34)
          }
        }
        walker.shadow.setDisplaySize(isChild ? 18 : 24, isChild ? 5 : 6).setPosition(x, y + 1)
        walker.lastX = x
        walker.lastFlip = flip

        if (visualState === 'dead' || performance.now() < walker.recoveredUntil) {
          this.showWalkerTag(walker, visualState === 'dead' ? '待复活' : walker.revived ? '已复活' : '已治疗',
            visualState === 'dead' ? 'muted' : 'birth', x, y - (visualState === 'dead' ? 29 : 59))
        } else if (!inTransit && life?.phase === 'birthReady') {
          const tagFloat = this.still ? 0 : Math.sin(t / 320 + walker.phase) * 1.5
          const text =
            life.birthBlock === 'full' ? '满床' : life.birthBlock ? '暂缓' : '待产'
          this.showWalkerTag(
            walker,
            text,
            life.birthBlock ? 'muted' : 'birth',
            x,
            y - 59 + tagFloat
          )
        } else if (!inTransit && trainingReady) {
          const tagFloat = this.still ? 0 : Math.sin(t / 320 + walker.phase) * 1.5
          this.showWalkerTag(walker, `${tStat}+1`, 'gold', x, y - 59 + tagFloat)
        } else if (!inTransit && isPairing && powered && !burning && person.sex === 'female') {
          const tagFloat = this.still ? 0 : Math.sin(t / 360 + walker.phase) * 1.2
          this.showWalkerTag(walker, '配对', 'pair', x + 15, y - 59 + tagFloat)
        } else {
          walker.readyTag?.setVisible(false)
        }
      })
    }

    for (const [roomId, { view }] of this.chambers) {
      const room = this.floorById.get(roomId)
      if (room?.kind !== 'lift') continue
      const ls = liftStates.get(roomId)
      view.setLiftActivity(Boolean(ls?.open), Boolean(ls?.active), ls?.dir ?? 0)
    }
  }

  feedback(id: string, message: string) {
    if (!this.connected || this.still) return false
    const room = readState(this.control).rooms.find((r) => r.id === id)
    if (!room) return false
    const w = roomWidth(room) * TILE
    const center = this.screen({ x: room.x * TILE + w / 2, y: room.y * FLOOR + FLOOR / 2 })
    if (center.x < 0 || center.x > this.viewport.width || center.y < 0 || center.y > this.viewport.height)
      return false
    const stroke = this.add
      .graphics()
      .lineStyle(3, 0xffe5a5)
      .strokeRoundedRect(room.x * TILE + 3, room.y * FLOOR + 3, w - 6, FLOOR - 6, 4)
    this.world.add(stroke)
    if (message) {
      const label = lettering(
        this,
        (room.x + roomWidth(room) / 2) * TILE,
        room.y * FLOOR + 60,
        message,
        12,
        '#fff2c3'
      )
        .setStroke('#1b3029', 3)
        .setOrigin(0.5, 1)
      this.world.add(label)
      this.tweens.add({
        targets: label,
        y: label.y - 18,
        alpha: 0,
        duration: 1200,
        ease: 'Sine.easeIn',
        onComplete: () => label.destroy(),
      })
    }
    this.tweens.add({ targets: stroke, alpha: 0, duration: 650, onComplete: () => stroke.destroy() })
    this.syncNext = 0
    return !!message
  }

  update(_time: number, delta: number) {
    if (!this.connected || document.hidden || this.hiddenAt !== null) return
    const now = performance.now()
    const rawDelta = this.lastFrameNow > 0 ? now - this.lastFrameNow : delta
    this.lastFrameNow = now
    const still = motionDisabled(this.systemMotion.matches)
    if (still !== this.still) {
      this.still = still
      document.documentElement.toggleAttribute('data-motion-off', still)
      if (still) {
        for (const walker of this.people.values()) {
          walker.routePlan = []
          walker.activeLiftCol = null
          walker.image.anims.stop()
          walker.animKey = ''
        }
        for (const tween of this.tweens.getTweens()) tween.complete()
      }
      this.syncNext = 0
      this.debugNext = 0
    }
    const dt = this.still ? 0 : clamp(rawDelta, 0, 500)
    this.animClock += dt
    if (now >= this.syncNext) {
      // The controller publishes fresh snapshots. Reconcile a large scene on a new
      // snapshot, explicit visual invalidation or the one-second timer for notices.
      if (!this.sceneV2 || this.chambers.size < 24 || this.syncNext === 0 ||
          readState(this.control) !== this.lastReconciled || now - this.lastSyncAt >= 1000) {
        this.sync()
        this.lastSyncAt = now
      }
      this.syncNext = now + 150
    }
    if (this.sceneV2) this.detail.sample(this.z, rawDelta)
    // Direct camera motion avoids rebuilding a full-resolution viewport on each gesture sample.
    // Fixed shots (including a dense overview) reuse one viewport texture.
    const moving = this.sceneV2 && this.chambers.size >= 24 && now - this.cameraMovedAt < 220
    this.skyFill.setVisible(moving)
    if (moving) {
      const canBake = now >= this.nextChunkBakeAt
      if (canBake) this.nextChunkBakeAt = now + (this.detail.pressure ? 100 : 32)
      this.chunks.draw(this.activeRooms, this.detail.band === 'overview' ? 1 :
        Math.min(this.artDensity, Math.max(1, Math.ceil(this.foreground.scaleX * this.z))),
        canBake ? 1 : 0)
      this.chunkLayer.setVisible(true)
      this.backdropSource.setVisible(true)
      this.backdrop.setVisible(false)
      this.backdropDirty = true
    } else if (this.backdropDirty || this.directScene) {
      this.chunkLayer.setVisible(false)
      for (const room of this.activeRooms) room.interior.setVisible(true)
      this.backdropSource.setVisible(false)
      this.backdrop.setVisible(true)
      const { width, height } = this.scale
      if (this.backdrop.width !== width || this.backdrop.height !== height)
        this.backdrop.resize(width, height, false)
      this.backdrop.fill(0x86adb0).draw(this.backdropSource)
      this.backdropDirty = false
    }
    this.actorRenderer.begin(this.z)
    this.directScene = moving
    this.animatePeople(this.animClock)
    this.raidView.paint(this.animClock, this.still, renderQuality)
    if (this.sceneV2) {
      const interval = this.detail.band === 'overview' ? 90 : this.detail.band === 'middle' ? 40 : 0
      if (now - this.detailUpdatedAt >= interval || this.still) {
        const elapsed = this.still ? 0 : Math.min(500, now - this.detailUpdatedAt)
        this.detailUpdatedAt = now
        let decorations = featureEnabled('effects') ? this.detail.decorationLimit : 0
        for (const room of this.activeRooms) {
          room.stepTimers(elapsed, this.still)
          if (room.hasFireEffects) {
            room.animate(this.still ? 0 : this.animClock, elapsed, decorations)
            decorations -= room.smokeAndEmberCount
          } else {
            if (room.ownsFirePool) room.releaseFirePool()
            room.animate(this.still ? 0 : this.animClock, elapsed)
          }
        }
      }
    } else {
      for (const { view } of this.chambers.values()) {
        view.stepTimers(dt, this.still)
        if (view.root.visible) view.animate(this.still ? 0 : this.animClock, dt)
      }
    }
    if (this.qa && now >= this.debugNext) {
      this.publishLayout()
      this.debugNext = now + 75
    }
  }

  private resourceStats() {
    const textures = this.textures.getTextureKeys()
    let sourceBytes = 0
    for (const key of textures) {
      const texture = this.textures.get(key)
      if (texture instanceof Phaser.Textures.DynamicTexture || key.startsWith('v2-environment-')) continue
      for (const source of texture.source) {
        // Phaser Text resizes its backing canvas after creating the (initially 1×1) source.
        const image = source.image
        sourceBytes += image instanceof HTMLCanvasElement ? image.width * image.height * 4 :
          source.width * source.height * 4
      }
    }
    let particles = 0
    for (const { view } of this.chambers.values()) particles += view.smokeAndEmberCount
    return { ...this.chunks.stats, loopRunning: this.game.loop.running, suspended: this.hiddenAt !== null, sharedCaptions: this.captions?.count ?? 0, sourceTextureBytes: sourceBytes,
      textureCount: textures.length, viewportBytes: this.backdrop.width * this.backdrop.height * 4,
      canvasBytes: this.game.canvas.width * this.game.canvas.height * 4,
      visibleRooms: this.activeRooms.length, rooms: this.chambers.size, smokeAndEmbers: particles,
      smokeAndEmberLimit: this.detail.decorationLimit, pressure: this.detail.pressure, lod: this.detail.band,
      strategy: this.directScene ? 'moving-chunks' : 'viewport' }
  }

  /** Active only in QA sessions. Coordinates are CSS pixels relative to the playable viewport. */
  private publishLayout() {
    const rooms: Record<string, Point> = {},
      ready: Record<string, Point> = {},
      residents: Record<string, Point> = {},
      anims: Record<
        string,
        {
          key: string
          frame: string
          playing: boolean
          skin: number
          state: ResidentVisualState
          worldX: number
          worldY: number
          targetRoomId: string
          weapon: string | null
          modular: boolean
          outfit: string | null
        }
      > = {},
      battles: Record<string, NonNullable<Chamber['battleSnapshot']>> = {},
      lifts: Record<string, { doorOpen: number; active: boolean; direction: -1 | 0 | 1 }> = {},
      fires: Record<
        string,
        {
          burning: boolean
          extinguishing: boolean
          flameLife: number
          smokeLife: number
          intensity: number
          activeFlames: number
        }
      > = {},
      sites: Record<string, Point> = {}
    for (const [id, { view }] of this.chambers) {
      const r = this.floorById.get(id)!
      rooms[id] = this.screen({ x: r.x * TILE + view.width / 2, y: r.y * FLOOR + 29 })
      if (view.badge.visible)
        ready[id] = this.screen({ x: r.x * TILE + view.width - 40, y: r.y * FLOOR + view.badge.y })
      if (r.kind === 'lift') lifts[id] = view.liftSnapshot
      const battle = view.battleSnapshot
      if (battle && battle.enemies.length) battles[id] = battle
      const fireSnap = view.fireSnapshot
      if (fireSnap.burning || fireSnap.extinguishing) fires[id] = fireSnap
    }
    for (const [id, walker] of this.people) {
      if (walker.image.visible) {
        residents[id] = this.screen({ x: walker.image.x, y: walker.image.y - 23 })
        anims[id] = {
          key: this.still ? walker.animKey : walker.image.anims.currentAnim?.key ?? walker.animKey,
          frame: String(walker.image.frame.name),
          playing: walker.image.anims.isPlaying,
          skin: walker.skinIndex,
          state: walker.state,
          worldX: Number(walker.image.x.toFixed(1)),
          worldY: Number(walker.image.y.toFixed(1)),
          targetRoomId: walker.home,
          weapon: walker.weapon?.visible || (walker.image.modular && walker.state !== 'dead') ? walker.image.look.weapon ?? null : null,
          modular: walker.image.modular, outfit: walker.image.look.outfit ?? null,
        }
      }
    }
    for (const s of this.sites)
      sites[s.x + ',' + s.y] = this.screen({ x: (s.x + s.width / 2) * TILE, y: (s.y + 0.5) * FLOOR })
    this.host.dataset.layout = JSON.stringify({
      rooms,
      ready,
      residents,
      anims,
      lifts,
      fires,
      battles,
      raid: this.raidView.snapshot(),
      sites,
      placing: this.placing,
      zoom: this.z,
    })
  }
}

export function createWorld(
  parent: HTMLElement,
  c: Controller | PresentationController,
  adapter?: GrowthViewAdapter
) {
  const scene = new ShelterScene(parent, c, adapter)
  const density = () => effectiveDpr(renderQuality, window.devicePixelRatio)
  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    parent,
    scene: [scene],
    banner: false,
    backgroundColor: '#84abae',
    audio: { noAudio: true },
    scale: {
      mode: Phaser.Scale.NONE,
      width: Math.max(1, Math.floor(parent.clientWidth * density())),
      height: Math.max(1, Math.floor(parent.clientHeight * density())),
    },
    render: { antialias: true, roundPixels: false, clearBeforeRender: false },
    fps: { target: 60 },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
  })
  const resize = () => {
    const w = parent.clientWidth, h = parent.clientHeight
    if (!game.isBooted || !w || !h) return
    const width = Math.max(1, Math.floor(w * density()))
    const height = Math.max(1, Math.floor(h * density()))
    if (game.scale.width !== width || game.scale.height !== height) game.scale.resize(width, height)
    scene.resizeViewport(w, h)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(parent)
  qualityChanges.addEventListener('change', resize)
  // A window can move to another display without changing its CSS size.
  let display = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
  const onDisplayChange = () => {
    display = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    display.addEventListener('change', onDisplayChange, { once: true })
    resize()
  }
  display.addEventListener('change', onDisplayChange, { once: true })
  let destroyed = false
  const destroy = () => {
    if (destroyed) return
    destroyed = true
    observer.disconnect()
    qualityChanges.removeEventListener('change', resize)
    display.removeEventListener('change', onDisplayChange)
    game.destroy(true)
  }
  return {
    zoom: (factor: number) => scene.zoom(factor),
    home: () => scene.home(),
    focus: (id: string) => scene.focus(id),
    place: (kind: PresentationKind | null) => scene.place(kind),
    feedback: (id: string, msg: string) => scene.feedback(id, msg),
    destroy,
  }
}
