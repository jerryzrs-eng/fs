import Phaser from 'phaser'
import type { Controller, Kind, Room } from '../core/types'
import { ROOM_TYPES, RULES } from '../config/balance'
import { bindGestures, type Point } from '../input/gestures'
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
  Chamber,
  FLOOR,
  TILE,
  lettering,
  prepareRoomFrames,
  registerResidentAnims,
  type AnimClipName,
} from './chamber'
import { walkRoute, alongRoute } from './walking'

interface Site {
  x: number
  y: number
  width: number
}
interface Walker {
  image: Phaser.GameObjects.Sprite
  shadow: Phaser.GameObjects.Ellipse
  readyTag?: Phaser.GameObjects.Container
  readyBg?: Phaser.GameObjects.Graphics
  readyLabel?: Phaser.GameObjects.Text
  readyStyleKey?: string
  phase: number
  stagger: number
  timeScale: number
  skinIndex: number
  home: string
  route: Point[]
  arrived: number
  animKey: string
  lastX: number
  lastFlip: boolean
}
const clamp = Phaser.Math.Clamp
const art = import.meta.env.BASE_URL + 'assets/art/'

class ShelterScene extends Phaser.Scene {
  private sky!: Phaser.GameObjects.Image
  private soil!: Phaser.GameObjects.TileSprite
  private backdrop!: Phaser.GameObjects.RenderTexture
  private backdropSource!: Phaser.GameObjects.Container
  private staticWorld!: Phaser.GameObjects.Container
  private interiors!: Phaser.GameObjects.Container
  private backdropDirty = true
  private world!: Phaser.GameObjects.Container
  private rooms!: Phaser.GameObjects.Container
  private residents!: Phaser.GameObjects.Container
  private outlines!: Phaser.GameObjects.Graphics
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
  private burningIds = new Set<string>()
  private placing: PresentationKind | null = null
  private carrying: { id: string; position: Point } | null = null
  private syncNext = 0
  private debugNext = 0
  private lastTime = 0
  private connected = false
  private unbind?: () => void
  private readonly qa = new URLSearchParams(location.search).get('qa') === '1'
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(
    private host: HTMLElement,
    private control: Controller | PresentationController,
    private adapter?: GrowthViewAdapter
  ) {
    super({ key: 'shelter' })
  }
  preload() {
    this.load.svg('vector:panorama', art + 'landscape.svg', { width: 2048, height: 256 })
    this.load.svg('vector:fire', art + 'fire.svg', { width: 288, height: 128 })
    this.load.svg('vector:earth', art + 'earth.svg', { width: 512, height: 384 })
    const roomKinds = new Set<string>([...Object.keys(ROOM_TYPES), ...TRAINING_ROOM_KINDS])
    for (const kind of roomKinds) {
      this.load.svg('vector:' + kind, art + kind + '.svg', { width: kind === 'lift' ? 240 : 480, height: 232 })
    }
    for (let i = 0; i < 6; i++) {
      this.load.svg('vector:person' + i + '-anim', art + 'person-' + i + '-anim.svg', {
        width: 256,
        height: 108 * ANIM_SHEET_ROWS.length,
      })
    }
  }
  create() {
    // Canvas drawImage can replay the SVG display list on every animation frame.
    // Bake each shared illustration once, including the full resident animation sheet.
    for (const key of this.textures.getTextureKeys()) {
      if (!key.startsWith('vector:')) continue
      const source = this.textures.get(key).getSourceImage() as HTMLImageElement
      const bitmap = this.textures.createCanvas(key.slice(7), source.width, source.height)!
      bitmap.context.drawImage(source, 0, 0)
      bitmap.refresh()
      this.textures.remove(key)
    }
    prepareRoomFrames(this)
    registerResidentAnims(this)
    if (this.qa) {
      // Resolve the real Phaser animation frames once for browser acceptance.
      const clips = Array.from({ length: 6 }, (_, i) => this.anims.getAnimsFromTexture('person' + i + '-anim')).flat().map(key => this.anims.get(key))
      this.host.dataset.animationFrames = JSON.stringify(Object.fromEntries(clips.map(anim => [
        anim.key, anim.frames.filter(f => this.textures.get(f.textureKey).has(String(f.textureFrame))).length,
      ])))
    }
    this.backdropSource = this.add.container().setVisible(false)
    this.backdrop = this.add.renderTexture(0, 0, this.scale.width, this.scale.height).setOrigin(0)
    this.sky = this.add.image(0, 0, 'panorama').setOrigin(0.5, 1)
    this.soil = this.add.tileSprite(0, 0, 1, 1, 'earth').setOrigin(0)
    this.staticWorld = this.add.container()
    this.interiors = this.add.container()
    this.world = this.add.container()
    this.sitesLayer = this.add.graphics()
    this.rooms = this.add.container()
    this.residents = this.add.container()
    this.outlines = this.add.graphics()
    this.staticWorld.add([this.sitesLayer, this.interiors])
    this.backdropSource.add([this.sky, this.soil, this.staticWorld])
    this.world.add([this.rooms, this.residents, this.outlines])
    for (let i = 0; i < RULES.grid.floors; i++) {
      this.depthMarkers.push(
        lettering(this, 0, 0, 'B' + String(i + 1).padStart(2, '0'), 10, '#b6c0ae')
          .setPadding(5, 3, 5, 3)
          .setBackgroundColor('#23302c')
          .setOrigin(0, 0.5)
          .setAlpha(0.84)
      )
    }
    this.connected = true
    this.home()
    this.scale.on('resize', this.home, this)
    this.sync()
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
        const room = this.roomAt(this.local(p))
        if (room && readState(this.control).residents.find((person) => person.id === id)?.roomId !== room.id)
          await dispatchAction(this.control, { type: 'assign', residentId: id, roomId: room.id })
        this.sync()
      },
      heldResident: (id) => this.control.open('resident', id),
      cancelCarry: () => {
        this.carrying = null
        this.outlines.clear()
      },
    })
    this.events.once('shutdown', () => {
      this.connected = false
      this.unbind?.()
      this.scale.off('resize', this.home, this)
    })
    this.host.dataset.ready = 'true'
  }
  private local(p: Point): Point {
    return { x: (p.x - this.offset.x) / this.z, y: (p.y - this.offset.y) / this.z }
  }
  private screen(p: Point): Point {
    return { x: p.x * this.z + this.offset.x, y: p.y * this.z + this.offset.y }
  }
  home() {
    if (!this.connected) return
    const { width: w, height: h } = this.scale
    const rooms = readState(this.control).rooms
    const left = Math.min(...rooms.map((r) => r.x)) * TILE
    const right = Math.max(...rooms.map((r) => r.x + roomWidth(r))) * TILE
    const depth = (Math.max(...rooms.map((r) => r.y)) + 1) * FLOOR
    // Reserve some surface for the guide on short landscape screens.
    const occupiedHeight = depth > 2 * FLOOR ? 0.76 : h < 450 ? 0.6 : 0.66
    this.homeScale = clamp(Math.min((w * 0.85) / (right - left), (h * occupiedHeight) / depth), 0.1, 1.85)
    this.z = this.homeScale
    const spare = h - depth * this.z
    this.initialGround = Math.max(spare * 0.79, Math.min(spare - 5, ((w * 1.12) / 8) * 0.85))
    this.offset = { x: (w - (right + left) * this.z) / 2, y: this.initialGround }
    this.project()
  }
  private project() {
    const { width: w, height: h } = this.scale
    this.offset.x = clamp(
      this.offset.x,
      w * 0.23 - RULES.grid.endX * TILE * this.z,
      w * 0.77 - RULES.grid.minX * TILE * this.z
    )
    const bottom = Math.min(RULES.grid.floors, Math.max(...readState(this.control).rooms.map((r) => r.y + 3)))
    this.offset.y = clamp(this.offset.y, h * 0.32 - bottom * FLOOR * this.z, h * 0.84)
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
    for (const { view } of this.chambers.values()) {
      const { x, y } = this.screen(view.root)
      const visible = x + view.width * this.z >= 0 && x <= w && y + FLOOR * this.z >= 0 && y <= h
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
    const center = { x: this.scale.width / 2, y: this.scale.height / 2 }
    this.scaleAround(factor, center, center)
  }
  focus(id: string) {
    if (!this.connected) return
    const st = readState(this.control)
    const person = st.residents.find((r) => r.id === id)
    const room =
      st.rooms.find((r) => r.id === (person?.roomId ?? id)) ??
      (person ? st.rooms.find((r) => r.kind === 'entrance') : undefined)
    if (!room) return
    this.z = Math.max(this.z, Math.min((this.scale.width * 0.55) / (roomWidth(room) * TILE), 1))
    this.offset = {
      x: this.scale.width * 0.5 - (room.x + roomWidth(room) / 2) * TILE * this.z,
      y: this.scale.height * 0.5 - (room.y + 0.5) * FLOOR * this.z,
    }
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
        return p.x > 30 && p.x < this.scale.width - 30 && p.y > 24 && p.y < this.scale.height - 24
      })
      if (!visible) {
        const site = this.sites[0]
        this.offset = {
          x: this.scale.width * 0.5 - (site.x + site.width / 2) * TILE * this.z,
          y: this.scale.height * 0.55 - (site.y + 0.5) * FLOOR * this.z,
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
      // Expand small figures to finger-sized targets, resolving overlaps by nearest torso.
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
  private dragOutline() {
    const p = this.carrying?.position
    this.outlines.clear()
    if (!p || !this.carrying) return
    const st = readState(this.control)
    const v03 = isPopulationV03Enabled(st, this.adapter)
    const life = v03 ? queryLifeStatus(st, this.carrying.id, this.adapter) : null
    const room = this.roomAt(p)
    const blockedDrop = Boolean(
      v03 &&
        life &&
        (!life.canAssign || (room && this.burningIds.has(room.id) && !life.canRescue))
    )
    const color = blockedDrop ? 0xe57a64 : 0xf8e3a2
    if (room) {
      this.outlines
        .lineStyle(3, color)
        .strokeRoundedRect(room.x * TILE + 3, room.y * FLOOR + 3, roomWidth(room) * TILE - 6, FLOOR - 6, 4)
    }
    this.outlines.lineStyle(2, color, 0.9).strokeEllipse(p.x, p.y + 16, 38, 10)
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
  private sync() {
    const st = readState(this.control)
    const existing = new Set(st.rooms.map((r) => r.id))
    for (const [id, item] of this.chambers) {
      if (!existing.has(id)) {
        item.view.dispose()
        this.chambers.delete(id)
        this.backdropDirty = true
      }
    }
    this.floorById = new Map(st.rooms.map((room) => [room.id, room]))
    this.cut = queryUnpoweredRooms(st, this.adapter)
    this.burningIds = new Set(st.incidents.map((i) => i.roomId))
    for (const room of st.rooms) {
      const key = [room.kind, room.x, room.y, room.level, room.size].join('.')
      let entry = this.chambers.get(room.id)
      if (!entry || entry.key !== key) {
        entry?.view.dispose()
        entry = { key, view: new Chamber(this, room) }
        this.interiors.add(entry.view.interior)
        this.rooms.add(entry.view.root)
        this.chambers.set(room.id, entry)
        this.backdropDirty = true
      }
      const burning = this.burningIds.has(room.id)
      const trainingActive =
        isTrainingRoomKind(room.kind) &&
        st.residents.some(
          (p) => p.roomId === room.id && queryTrainingStatus(st, p.id, this.adapter)?.status === 'active'
        )
      const lightingChanged = entry.view.status(room, !this.cut.has(room.id), burning, trainingActive)
      if (lightingChanged) this.backdropDirty = true
    }
    this.syncPeople(st)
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
      st.incidents.map((i) => i.roomId).join(',')
    if (key !== this.sitesKey) {
      this.sitesKey = key
      this.drawSites(st)
      this.project()
    }
  }
  private drawSites(st: PresentationState) {
    const g = this.sitesLayer.clear()
    const kind = this.placing ?? 'quarters'
    const width = kind === 'lift' ? 1 : 2
    const sites: Site[] = []
    const minX = Math.min(...st.rooms.map((r) => r.x)) - width
    const maxX = Math.max(...st.rooms.map((r) => r.x + roomWidth(r)))
    const bottom = Math.max(...st.rooms.map((r) => r.y)) + 1
    for (let y = 0; y <= bottom; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (queryCanBuild(st, kind, x, y, this.adapter)) sites.push({ x, y, width })
      }
    }
    // Leave a single discoverable expansion bay while surveying. All valid bays appear while building.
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
    const ids = new Set(st.residents.map((r) => r.id))
    for (const [id, walker] of this.people) {
      if (!ids.has(id)) {
        walker.image.destroy()
        walker.shadow.destroy()
        walker.readyTag?.destroy()
        this.people.delete(id)
      }
    }
    this.roster.clear()
    const entrance = st.rooms.find((r) => r.kind === 'entrance')
    for (const p of st.residents) {
      const roomId = p.roomId ?? entrance?.id
      if (!roomId) continue
      const roster = this.roster.get(roomId) ?? []
      roster.push(p)
      this.roster.set(roomId, roster)
      const skinIndex = queryPortraitIndex(p, this.adapter)
      const animTexture = 'person' + skinIndex + '-anim'
      let walker = this.people.get(p.id)
      if (!walker) {
        const image = this.add.sprite(0, 0, animTexture, 'idle:0').setOrigin(0.5, 1).setScale(0.5)
        const shadow = this.add.ellipse(0, 0, 24, 6, 0x06130f, 0.36)
        this.residents.add([shadow, image])
        let hash = 0
        for (const char of p.id) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0
        walker = {
          image,
          shadow,
          phase: (hash % 353) * 0.059,
          stagger: hash % 8,
          timeScale: 0.92 + ((hash % 17) / 16) * 0.16,
          skinIndex,
          home: roomId,
          route: [],
          arrived: 0,
          animKey: '',
          lastX: Number.NaN,
          lastFlip: false,
        }
        this.people.set(p.id, walker)
      }
      if (walker.home !== roomId) {
        const target = this.floorById.get(roomId)!
        const feet = { x: walker.image.x, y: walker.image.y }
        const origin = this.roomAt({ x: feet.x, y: feet.y - 8 }) ?? this.floorById.get(walker.home)
        walker.route = this.still
          ? []
          : walkRoute(st.rooms as Room[], origin as Room | undefined, target as Room, feet)
        walker.home = roomId
        walker.arrived = this.lastTime
      }
    }
  }
  private applyWalkerClip(walker: Walker, skinIndex: number, clip: AnimClipName) {
    const nextAnimKey = `person${skinIndex}:${clip}`
    walker.skinIndex = skinIndex
    if (this.still) {
      if (walker.animKey !== nextAnimKey) {
        const anim = this.anims.get(nextAnimKey)
        const first = anim?.frames[0]
        if (first) walker.image.setTexture(first.textureKey, first.textureFrame)
        walker.image.anims.stop()
        walker.animKey = nextAnimKey
      }
      return
    }
    walker.image.anims.timeScale = walker.timeScale
    if (walker.animKey !== nextAnimKey) {
      const anim = this.anims.get(nextAnimKey)
      const startFrame = anim && anim.frames.length > 0 ? walker.stagger % anim.frames.length : 0
      walker.image.play({ key: nextAnimKey, startFrame })
      walker.animKey = nextAnimKey
    } else if (walker.image.anims.isPaused) {
      walker.image.anims.resume()
    } else if (!walker.image.anims.isPlaying) {
      walker.image.play(nextAnimKey, true)
    }
  }
  private animatePeople(t: number) {
    const st = readState(this.control)
    const v03 = isPopulationV03Enabled(st, this.adapter)
    for (const [id, people] of this.roster) {
      const room = this.floorById.get(id)
      if (!room) continue
      const w = roomWidth(room) * TILE
      const visible = !!this.chambers.get(room.id)?.view.root.visible
      const spec = roomSpec(room.kind)
      const powered = !this.cut.has(id)
      const burning = this.burningIds.has(id)
      const working = !!spec.resource && room.progress < 1 && powered && !burning
      const inTrainingRoom = isTrainingRoomKind(room.kind)
      const roomStat = roomTrainingStat(room.kind)

      people.forEach((person, index) => {
        const walker = this.people.get(person.id)!
        const onScreen = visible || this.carrying?.id === person.id || walker.route.length > 0
        walker.image.setVisible(onScreen)
        walker.shadow.setVisible(onScreen)
        if (!onScreen) {
          if (walker.image.anims.isPlaying) walker.image.anims.pause()
          walker.readyTag?.setVisible(false)
          return
        }
        const skinIndex = queryPortraitIndex(person, this.adapter)
        const phase = walker.phase
        const routine = (t * 0.00021 + phase) % 6
        const life = v03 ? queryLifeStatus(st, person.id, this.adapter) : null
        const isChild = life?.phase === 'child'
        const isMaternity = life?.phase === 'pregnant' || life?.phase === 'birthReady'
        const isPairing = life?.phase === 'pairing' && room.kind === 'quarters'

        const tv = inTrainingRoom ? queryTrainingStatus(st, person.id, this.adapter) : null
        const tStat = tv?.stat ?? roomStat ?? 'S'
        const trainingActive = inTrainingRoom && powered && !burning && tv?.status === 'active'
        const trainingReady = inTrainingRoom && !burning && tv?.status === 'ready'
        const stroll =
          !this.still &&
          routine < 1 &&
          !burning &&
          !working &&
          !trainingActive &&
          !trainingReady &&
          !(isPairing && powered)

        let x = room.x * TILE + 20 + ((w - 40) * (index + 0.5)) / people.length
        let flip = stroll ? Math.cos(routine * Math.PI * 2) < 0 : index % 2 === 1

        if (burning && (isChild || isMaternity)) {
          // Sheltering away from central flames along room bulkhead margins (P4)
          x = isChild
            ? room.x * TILE + 24 + (index % 2) * 14
            : room.x * TILE + w - 26 - (index % 2) * 14
          flip = !isChild
        } else if (isPairing && powered && !burning) {
          const pairIdx = (st.pairs ?? []).findIndex(
            (pr) => pr.motherId === person.id || pr.fatherId === person.id
          )
          const centerOffset = ((Math.max(0, pairIdx) + 0.5) * (w - 80)) / Math.max(1, (st.pairs ?? []).length)
          const centerX = room.x * TILE + 40 + centerOffset
          const isMotherSide = person.sex === 'female' || index % 2 === 0
          x = centerX + (isMotherSide ? -15 : 15)
          flip = !isMotherSide
        } else if (trainingActive || trainingReady) {
          const unit = Math.min(room.size - 1, Math.floor(index / 2))
          const slot = index % 2
          x = room.x * TILE + unit * 2 * TILE + (slot === 0 ? 58 : 178)
          flip = slot === 1
        } else if (stroll) {
          x += Math.sin(Math.min(1, routine) * Math.PI * 2) * Math.min(20, w / (people.length * 5))
        }

        let y = room.y * FLOOR + FLOOR - 10 + (index % 2) * 2
        let inTransit = false
        if (walker.route.length) {
          const moving = alongRoute(walker.route, { x, y }, (t - walker.arrived) * 0.32)
          if (moving) {
            if (Number.isFinite(walker.lastX) && Math.abs(moving.x - walker.lastX) > 0.05) {
              flip = moving.x < walker.lastX
            } else {
              flip = walker.lastFlip
            }
            x = moving.x
            y = moving.y
            inTransit = true
          } else {
            walker.route = []
          }
        }
        if (this.carrying?.id === person.id) {
          if (Number.isFinite(walker.lastX) && Math.abs(this.carrying.position.x - walker.lastX) > 0.25) {
            flip = this.carrying.position.x < walker.lastX
          } else {
            flip = walker.lastFlip
          }
          x = this.carrying.position.x
          y = this.carrying.position.y + 9
          inTransit = true
        }

        let clip: AnimClipName = 'idle'
        if (inTransit) {
          clip = isChild ? 'child-walk' : isMaternity ? 'preg-walk' : 'walk'
        } else if (burning) {
          clip = isChild ? 'child-evade' : isMaternity ? 'preg-evade' : 'firefight'
        } else if (isChild) {
          clip = stroll ? 'child-walk' : 'child-idle'
        } else if (isPairing && powered) {
          clip = 'pair'
        } else if (trainingActive) {
          clip = `train-${tStat}` as AnimClipName
        } else if (trainingReady) {
          clip = isMaternity ? 'preg-idle' : 'idle'
        } else if (isMaternity) {
          clip = stroll ? 'preg-walk' : working ? 'preg-work' : 'preg-idle'
        } else {
          clip = stroll ? 'walk' : working ? 'work' : 'idle'
        }

        this.applyWalkerClip(walker, skinIndex, clip)
        walker.lastX = x
        walker.lastFlip = flip
        walker.shadow.setDisplaySize(isChild ? 18 : 24, isChild ? 5 : 6).setPosition(x, y + 1)
        walker.image.setPosition(x, y).setFlipX(flip)

        if (!inTransit && life?.phase === 'birthReady') {
          const tagFloat = this.still ? 0 : Math.sin(t / 320 + phase) * 1.5
          const text =
            life.birthBlock === 'full' ? '满床' : life.birthBlock === 'fire' ? '暂缓' : '待产'
          this.showWalkerTag(
            walker,
            text,
            life.birthBlock ? 'muted' : 'birth',
            x,
            y - 59 + tagFloat
          )
        } else if (!inTransit && trainingReady) {
          const tagFloat = this.still ? 0 : Math.sin(t / 320 + phase) * 1.5
          this.showWalkerTag(walker, `${tStat}+1`, 'gold', x, y - 59 + tagFloat)
        } else if (!inTransit && isPairing && powered && !burning && person.sex === 'female') {
          const tagFloat = this.still ? 0 : Math.sin(t / 360 + phase) * 1.2
          this.showWalkerTag(walker, '配对', 'pair', x + 15, y - 59 + tagFloat)
        } else {
          walker.readyTag?.setVisible(false)
        }
      })
    }
  }
  feedback(id: string, message: string) {
    if (!this.connected) return false
    const room = readState(this.control).rooms.find((r) => r.id === id)
    if (!room) return false
    const w = roomWidth(room) * TILE
    const center = this.screen({ x: room.x * TILE + w / 2, y: room.y * FLOOR + FLOOR / 2 })
    if (center.x < 0 || center.x > this.scale.width || center.y < 0 || center.y > this.scale.height)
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
  update(time: number) {
    if (!this.connected) return
    this.lastTime = time
    if (time >= this.syncNext) {
      this.sync()
      this.syncNext = time + 160
    }
    // Scenery and room equipment share one opaque viewport bitmap until the camera,
    // building layout, or lighting changes. Residents and fire still animate each frame.
    if (this.backdropDirty) {
      const { width, height } = this.scale
      if (this.backdrop.width !== width || this.backdrop.height !== height)
        this.backdrop.resize(width, height, false)
      this.backdrop.fill(0x86adb0).draw(this.backdropSource)
      this.backdropDirty = false
    }
    for (const { view } of this.chambers.values()) if (view.root.visible) view.animate(this.still ? 0 : time)
    this.animatePeople(time)
    if (this.qa && time >= this.debugNext) {
      this.publishLayout()
      this.debugNext = time + 80
    }
  }
  /** Active only in QA sessions. Coordinates are CSS pixels relative to the playable viewport. */
  private publishLayout() {
    const rooms: Record<string, Point> = {},
      ready: Record<string, Point> = {},
      residents: Record<string, Point> = {},
      anims: Record<string, { key: string; frame: string; playing: boolean; skin: number }> = {},
      sites: Record<string, Point> = {}
    for (const [id, { view }] of this.chambers) {
      const r = this.floorById.get(id)!
      rooms[id] = this.screen({ x: r.x * TILE + view.width / 2, y: r.y * FLOOR + 29 })
      if (view.badge.visible)
        ready[id] = this.screen({ x: r.x * TILE + view.width - 40, y: r.y * FLOOR + view.badge.y })
    }
    for (const [id, walker] of this.people) {
      if (walker.image.visible) {
        residents[id] = this.screen({ x: walker.image.x, y: walker.image.y - 23 })
        anims[id] = {
          key: walker.image.anims.currentAnim?.key ?? walker.animKey,
          frame: String(walker.image.frame.name),
          playing: walker.image.anims.isPlaying,
          skin: walker.skinIndex,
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
  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    parent,
    scene: [scene],
    banner: false,
    backgroundColor: '#84abae',
    audio: { noAudio: true },
    scale: {
      mode: Phaser.Scale.NONE,
      width: Math.max(1, parent.clientWidth),
      height: Math.max(1, parent.clientHeight),
    },
    render: { antialias: true, roundPixels: false, clearBeforeRender: false },
    fps: { target: 60 },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
  })
  const observer = new ResizeObserver(() => {
    const w = parent.clientWidth,
      h = parent.clientHeight
    if (game.isBooted && w && h && (game.scale.width !== w || game.scale.height !== h))
      game.scale.resize(w, h)
  })
  observer.observe(parent)
  return {
    zoom: (factor: number) => scene.zoom(factor),
    home: () => scene.home(),
    focus: (id: string) => scene.focus(id),
    place: (kind: PresentationKind | null) => scene.place(kind),
    feedback: (id: string, msg: string) => scene.feedback(id, msg),
    destroy: () => {
      observer.disconnect()
      game.destroy(true)
    },
  }
}
