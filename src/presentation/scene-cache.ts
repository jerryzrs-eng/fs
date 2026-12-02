import { budget } from './budget'
import type Phaser from 'phaser'
import { FLOOR, TILE, type Chamber } from '../scenes/chamber'

/** #30 cache.js and stage.js, adapted for the native Phaser room interiors (see docs/PRESENTATION_SCENE.md). */
const PIXEL_LIMIT = budget.sceneChunkBytes / 4
const CHUNK_COUNT = budget.sceneChunks
const GROUP_WIDTH = TILE * 4
type Band = 'overview' | 'middle' | 'near'
type Chunk = { surface: Phaser.GameObjects.RenderTexture; pixels: number; lastUsed: number }

export class SceneDetail {
  band: Band = 'middle'
  pressure = 0
  private slow = 0
  private fast = 0
  private elapsed = 0

  sample(zoom: number, ms: number) {
    if (!(this.band === 'overview' && zoom < .44 || this.band === 'near' && zoom > .75))
      this.band = zoom < .36 ? 'overview' : zoom > .88 ? 'near' : 'middle'
    this.elapsed += ms
    this.slow = ms > 26 ? this.slow + 1 : Math.max(0, this.slow - 1)
    this.fast = ms < 20 ? this.fast + 1 : 0
    if (this.elapsed < 1200) return
    const next = this.slow >= 12 ? Math.min(2, this.pressure + 1)
      : this.fast >= 150 ? Math.max(0, this.pressure - 1) : this.pressure
    if (next !== this.pressure) {
      this.pressure = next
      this.slow = this.fast = this.elapsed = 0
    }
  }

  get decorationLimit() {
    return Math.floor([80, 42, 18][this.pressure]! * (this.band === 'overview' ? .45 : 1))
  }
}

export class RoomChunks {
  private readonly entries = new Map<string, Chunk>()
  private readonly groups = new Map<string, Set<Chamber>>()
  private pixels = 0
  private frame = 0
  private density = 0
  private misses = 0
  private hits = 0
  private failed = false

  constructor(private readonly layer: Phaser.GameObjects.Container) {}

  private key(room: Chamber) {
    return Math.floor(room.root.x / GROUP_WIDTH) + ',' + room.root.y
  }

  attach(room: Chamber) {
    const key = this.key(room)
    let group = this.groups.get(key)
    if (!group) this.groups.set(key, group = new Set())
    group.add(room)
    this.drop(key)
  }

  detach(room: Chamber) {
    const key = this.key(room)
    const group = this.groups.get(key)
    group?.delete(room)
    if (!group?.size) this.groups.delete(key)
    this.drop(key)
  }

  invalidate(room: Chamber) { this.drop(this.key(room)) }

  private drop(key: string) {
    const entry = this.entries.get(key)
    if (!entry) return
    this.entries.delete(key)
    this.pixels -= entry.pixels
    entry.surface.destroy()
  }

  clear() {
    for (const key of this.entries.keys()) this.drop(key)
    this.failed = false
  }

  /** Store whole rooms in the bucket of their left edge. A three-unit room is never split at a seam. */
  private bake(key: string, rooms: Set<Chamber>, density: number) {
    let left = Infinity, right = -Infinity
    for (const room of rooms) {
      left = Math.min(left, room.root.x)
      right = Math.max(right, room.root.x + room.width)
    }
    const width = Math.ceil((right - left) * density)
    const height = Math.ceil(FLOOR * density)
    const pixels = width * height
    if (pixels > PIXEL_LIMIT || width > 3072) return
    while (this.pixels + pixels > PIXEL_LIMIT || this.entries.size >= CHUNK_COUNT) {
      const eldest = this.entries.entries().next().value
      if (!eldest || eldest[1].lastUsed === this.frame) return
      this.drop(eldest[0])
    }
    const top = rooms.values().next().value!.root.y
    const surface = this.layer.scene.add.renderTexture(left, top, width, height).setOrigin(0)
    try {
      for (const { interior } of rooms) {
        const x = interior.x, y = interior.y
        try {
          interior.setScale(density)
          surface.draw(interior, (x - left) * density, 0)
        } finally {
          interior.setPosition(x, y).setScale(1)
        }
      }
      surface.setScale(1 / density)
      this.layer.add(surface)
      const entry = { surface, pixels, lastUsed: this.frame }
      this.entries.set(key, entry)
      this.pixels += pixels
      return entry
    } catch (error) {
      surface.destroy()
      throw error
    }
  }

  draw(visible: readonly Chamber[], density: number, buildBudget: number) {
    this.frame++
    if (density !== this.density) { this.clear(); this.density = density }
    for (const entry of this.entries.values()) entry.surface.setVisible(false)
    const keys = new Set<string>()
    for (const room of visible) {
      room.interior.setVisible(true)
      keys.add(this.key(room))
    }
    for (const key of keys) {
      let entry = this.entries.get(key)
      const rooms = this.groups.get(key)!
      if (entry) {
        this.hits++
        this.entries.delete(key)
        this.entries.set(key, entry)
      } else {
        this.misses++
        if (this.failed || buildBudget <= 0) continue
        buildBudget--
        try { entry = this.bake(key, rooms, density) }
        catch { this.failed = true }
      }
      if (!entry) continue
      entry.lastUsed = this.frame
      entry.surface.setVisible(true)
      for (const room of rooms) room.interior.setVisible(false)
    }
  }

  get stats() {
    return { chunks: this.entries.size, chunkBytes: this.pixels * 4,
      chunkLimitBytes: PIXEL_LIMIT * 4, chunkCountLimit: CHUNK_COUNT,
      hits: this.hits, misses: this.misses, chunkFallback: this.failed }
  }
}
