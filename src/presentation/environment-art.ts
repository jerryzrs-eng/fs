import { budget } from './budget'
import type Phaser from 'phaser'
import type { PresentationState } from '../ui/growth-view'
import { effectiveDpr, renderQuality } from '../ui/render-quality'
import { featureEnabled } from './mode'
import { registerResources } from './resources'

const artRoot = import.meta.env.BASE_URL + 'assets/'
const candidateRoot = artRoot + 'presentation-v2/environment/'
const failedPanelImages = new Set<string>()
const selected = new Set(['storageRoom', 'medbay', 'medicalKit', 'glowMoth', 'glowMoth-anim'])

export function environmentArtURL(name: string) {
  const root = featureEnabled('art') && selected.has(name) && !failedPanelImages.has(name)
    ? candidateRoot : artRoot + 'art/'
  return root + name + '.svg'
}

export function useClassicImageOnError(event: Event) {
  const image = event.target
  if (!(image instanceof HTMLImageElement)) return
  const src = image.getAttribute('src') ?? ''
  if (!src.startsWith(candidateRoot)) return
  const name = src.slice(candidateRoot.length, -4)
  if (selected.has(name)) {
    failedPanelImages.add(name)
    image.src = artRoot + 'art/' + name + '.svg'
  }
}

export function addRoomSeams(texture: Phaser.Textures.Texture) {
  const { width, height } = texture.getSourceImage()
  const trim = Math.round(width * .042)
  texture.add('left', 0, 0, 0, width - trim, height)
  texture.add('right', 0, trim, 0, width - trim, height)
  texture.add('middle', 0, trim, 0, width - 2 * trim, height)
}

const sheets = ['storageRoom', 'medbay', 'glowMoth-anim'] as const
type Sheet = typeof sheets[number]
const isSheet = (name: string): name is Sheet => sheets.includes(name as Sheet)
const suffix = (name: string, density: number) => 'v2-environment-' + name + '-' + density
type Entry = { image?: HTMLImageElement; bitmap?: HTMLCanvasElement }

export class EnvironmentArt {
  private entries = new Map<string, Entry>()
  private wanted = new Set<string>()
  private density = 1
  private errors = 0
  private suspended = false
  private unregister: () => void

  constructor(private scene: Phaser.Scene, private refresh: () => void) {
    this.unregister = registerResources('art', () => {
      let decodedBytes = 0, pending = 0, textures = 0
      for (const entry of this.entries.values()) {
        if (entry.image) pending++
        if (entry.bitmap) {
          textures++
          decodedBytes += entry.bitmap.width * entry.bitmap.height * 4
        }
      }
      return { decodedBytes, pending, textures, errors: this.errors, limitTextures: budget.environmentSheets,
        limitBytes: budget.environmentBytes }
    })
  }

  suspend() {
    this.suspended = true
    this.wanted.clear()
    return this.entries.size > 0
  }

  resume() {
    this.suspended = false
  }

  sync(state: PresentationState) {
    this.wanted.clear()
    if (this.suspended || document.hidden || !featureEnabled('art')) return
    this.density = Math.ceil(effectiveDpr(renderQuality, window.devicePixelRatio))
    for (const room of state.rooms) if (isSheet(room.kind)) this.request(room.kind)
    if (state.incidents.some(i => i.type === 'infestation' && i.enemies.some(e => e.kind === 'glowMoth'))) {
      this.request('glowMoth-anim')
    }
  }

  texture(name: string) {
    const key = suffix(name, this.density)
    return this.wanted.has(key) && this.entries.get(key)?.bitmap ? key : name
  }

  private request(name: Sheet) {
    const density = this.density
    const key = suffix(name, density)
    this.wanted.add(key)
    if (this.entries.has(key)) return
    const image = new Image()
    const entry: Entry = { image }
    this.entries.set(key, entry)
    image.onload = () => {
      if (this.entries.get(key) !== entry || !this.wanted.has(key)) return
      const bitmap = document.createElement('canvas')
      try {
        const [width, height] = name === 'glowMoth-anim' ? [256, 176] : [240, 116]
        if (image.naturalWidth !== width || image.naturalHeight !== height) {
          throw new Error('Unexpected environment art dimensions')
        }
        bitmap.width = image.naturalWidth * density
        bitmap.height = image.naturalHeight * density
        bitmap.getContext('2d')!.drawImage(image, 0, 0, bitmap.width, bitmap.height)
        const texture = this.scene.textures.create(key, bitmap)
        if (!texture) throw new Error('Environment texture allocation failed')
        texture.add('__BASE', 0, 0, 0, bitmap.width, bitmap.height)
        if (name === 'glowMoth-anim') {
          const w = bitmap.width / 4, h = bitmap.height / 4
          for (const [row, pose] of ['idle', 'attack', 'hit', 'fall'].entries()) {
            for (let col = 0; col < 4; col++) texture.add(pose + ':' + col, 0, col * w, row * h, w, h)
          }
        } else addRoomSeams(texture)
        entry.bitmap = bitmap
        this.refresh()
      } catch {
        if (this.scene.textures.exists(key)) this.scene.textures.remove(key)
        bitmap.width = bitmap.height = 0
        this.errors++
      } finally {
        entry.image = undefined
        image.onload = image.onerror = null
      }
    }
    image.onerror = () => {
      entry.image = undefined
      image.onload = image.onerror = null
      this.errors++
    }
    image.src = candidateRoot + name + '.svg'
  }

  // Called after chamber/foe reconciliation. No live sprite points at a retired key.
  trim() {
    for (const [key, entry] of this.entries) {
      if (this.wanted.has(key)) continue
      if (entry.image) {
        entry.image.onload = entry.image.onerror = null
        entry.image.removeAttribute('src')
      }
      if (entry.bitmap) {
        this.scene.textures.remove(key)
        entry.bitmap.width = entry.bitmap.height = 0
      }
      this.entries.delete(key)
    }
  }

  destroy() {
    this.wanted.clear()
    this.trim()
    this.unregister()
  }
}
