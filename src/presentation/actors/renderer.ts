import { budget } from '../budget'
import Phaser from 'phaser'
import { featureEnabled } from '../mode'
import { registerResources } from '../resources'
import { effectiveDpr, renderQuality } from '../../ui/render-quality'
import type { EquipmentLook } from './appearance'
import { drawPose } from './paint'

const cellW = 80, cellH = 72, footX = 40, footY = 66
const maxCacheBytes = budget.actorStripBytes
const maxStrips = budget.actorStrips
const params = new URLSearchParams(location.search)
const cacheEnabled = params.get('actorCache') !== 'off'
const projectionEnabled = params.get('actorLod') !== 'off'

// Physical pixels per logical character pixel. Dead bands keep zoom gestures from
// rebuilding the same atlas repeatedly near the 1x/2x transitions.
function actorDensity(max: number, zoom: number, current: number) {
  if (!projectionEnabled) return max
  const projected = zoom * max
  if (projected <= (current === 1 ? 1.1 : .85)) return 1
  if (projected <= (current === 2 ? 2.1 : 1.85)) return Math.min(max, 2)
  return max
}

function surface(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

export class ActorRenderer {
  private density = 0
  private generation = 0
  private targetDensity = 0
  private atlas?: HTMLCanvasElement
  private scratch?: HTMLCanvasElement
  private strips = new Map<string, { sheet: HTMLCanvasElement; used: number }>()
  private bakesLeft = 0
  private now = 0
  private direct = 0
  private cached = 0
  private failures = 0
  private readonly unregister = registerResources('actors', () => this.stats())

  get ready() { return !!this.atlas }

  begin(zoom: number) {
    this.bakesLeft = 2
    this.now = performance.now()
    if (!featureEnabled('actors')) {
      if (this.targetDensity) this.release()
      return
    }
    const max = Math.ceil(effectiveDpr(renderQuality, devicePixelRatio))
    const target = actorDensity(max, zoom, this.targetDensity)
    if (target === this.targetDensity) return
    this.targetDensity = target
    const generation = ++this.generation
    if (target !== this.density) void this.load(target, generation)
  }

  private async load(d: number, generation: number) {
    try {
      const image = new Image()
      image.src = import.meta.env.BASE_URL + 'assets/art/presentation-v2-actors.svg'
      await image.decode()
      if (generation !== this.generation) return
      const atlas = surface(image.naturalWidth*d, image.naturalHeight*d)
      atlas.getContext('2d')!.drawImage(image, 0, 0, atlas.width, atlas.height)
      // Keep the previous valid texture on screen until its replacement is ready.
      this.clearSurfaces()
      this.density = d
      this.atlas = atlas
    } catch {
      if (generation === this.generation) this.failures++
    }
  }

  draw(ctx: CanvasRenderingContext2D, actor: ResidentSprite, frame: number) {
    const d = this.density
    const w = cellW*d, h = cellH*d
    const key = actor.poseKey
    const action = actor.pose!
    let strip = this.strips.get(key)
    const slots = Math.min(maxStrips, Math.floor(maxCacheBytes / (w * h * 4 * 4)))
    if (!strip && cacheEnabled && this.bakesLeft && this.now - actor.poseSince >= 400) {
      if (this.strips.size >= slots) {
        const oldest = this.strips.entries().next().value
        if (oldest && this.now - oldest[1].used > 2000) {
          this.strips.delete(oldest[0])
          oldest[1].sheet.width = oldest[1].sheet.height = 1
        }
      }
      if (this.strips.size < slots) {
        const sheet = surface(w*4,h)
        const g = sheet.getContext('2d')!
        for (let i = 0; i < 4; i++) {
          g.setTransform(d,0,0,d, (cellW*i + footX)*d, footY*d)
          drawPose(g, this.atlas!, d, actor.look, action, i)
        }
        this.bakesLeft--
        strip = {sheet, used: this.now}
      }
    }
    if (strip) {
      this.strips.delete(key)
      this.strips.set(key, strip)
      strip.used = this.now
      ctx.drawImage(strip.sheet, frame*w,0,w,h, -footX,-footY,cellW,cellH)
      this.cached++
    } else {
      // One scratch surface regardless of the number of distinct combinations.
      const sheet = this.scratch ??= surface(w,h)
      const g = sheet.getContext('2d')!
      g.setTransform(1,0,0,1,0,0)
      g.clearRect(0,0,w,h)
      g.setTransform(d,0,0,d,footX*d,footY*d)
      drawPose(g, this.atlas!, d, actor.look, action, frame)
      ctx.drawImage(sheet, -footX,-footY,cellW,cellH)
      this.direct++
    }
  }

  fail() {
    this.generation++
    this.clearSurfaces() // Retry on a quality, projection, lifecycle or renderer change.
    this.failures++
  }

  release() {
    this.generation++
    this.targetDensity = 0
    this.clearSurfaces()
  }

  private clearSurfaces() {
    for (const {sheet} of this.strips.values()) sheet.width = sheet.height = 1
    this.strips.clear()
    if (this.atlas) this.atlas.width = this.atlas.height = 1
    if (this.scratch) this.scratch.width = this.scratch.height = 1
    this.scratch = this.atlas = undefined
    this.density = 0
  }

  private stats() {
    const bytes = (s?: HTMLCanvasElement) => s ? s.width*s.height*4 : 0
    const cacheBytes = this.strips.size * cellW*cellH*16*this.density**2
    const sourceBytes = bytes(this.atlas)
    const scratchBytes = bytes(this.scratch)
    return {bytes: cacheBytes+sourceBytes+scratchBytes, sourceBytes, scratchBytes, cacheBytes,
      textures: Number(!!this.atlas)+Number(!!this.scratch)+this.strips.size,
      strips: this.strips.size, cacheCapBytes: maxCacheBytes, stripLimit: maxStrips,
      density: this.density, targetDensity: this.targetDensity, directFrames: this.direct, cachedFrames: this.cached, failures: this.failures}
  }

  destroy() { this.release(); this.unregister() }
}

export class ResidentSprite extends Phaser.GameObjects.Sprite {
  look: EquipmentLook = {skin: 0}
  pose: string | null = null
  poseSince = 0
  poseKey = ''
  constructor(scene: Phaser.Scene, x: number, y: number, texture: string, frame: string,
    private readonly actors: ActorRenderer, private readonly artDensity: number) {
    super(scene,x,y,texture,frame)
  }

  get modular() { return this.pose !== null && this.actors.ready }

  select(action: string | null) {
    this.pose = action
    const {skin, outfit, weapon} = this.look
    const key = [skin, outfit, weapon, action].join('/')
    if (key !== this.poseKey) {
      this.poseKey = key
      this.poseSince = performance.now()
    }
  }

  renderCanvas(renderer: Phaser.Renderer.Canvas.CanvasRenderer, src: ResidentSprite,
    camera: Phaser.Cameras.Scene2D.Camera, parent?: Phaser.GameObjects.Components.TransformMatrix) {
    camera.addToRenderList(src)
    if (this.modular) {
      const ctx = renderer.currentContext
      if (!Phaser.Renderer.Canvas.SetTransform(renderer, ctx, src, camera, parent)) return
      try {
        ctx.scale(src.flipX ? -this.artDensity : this.artDensity, this.artDensity)
        const frame = Number(String(src.frame.name).at(-1))
        this.actors.draw(ctx, this, Number.isInteger(frame) && frame >= 0 && frame < 4 ? frame : 0)
        return
      } catch {
        this.actors.fail()
      } finally {
        ctx.restore()
      }
    }
    renderer.batchSprite(src, src.frame, camera, parent)
  }
}
