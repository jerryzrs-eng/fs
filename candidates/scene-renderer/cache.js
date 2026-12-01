export function surface(w, h) {
  const c = document.createElement('canvas')
  c.width = Math.ceil(w)
  c.height = Math.ceil(h)
  return c
}
export class SurfacePool {
  constructor(maxPixels, maxCount = 128) {
    this.maxPixels = maxPixels
    this.maxCount = maxCount
    this.map = new Map()
    this.pixels = 0
    this.evictions = 0
  }
  lookup(key) {
    const found = this.map.get(key)
    if (found) {
      this.map.delete(key)
      this.map.set(key, found)
    }
    return found
  }
  drop(key) {
    const c = this.map.get(key)
    if (!c) return
    this.pixels -= c.width * c.height
    this.map.delete(key)
    c.width = c.height = 1
  }
  acquire(key, w, h, paint) {
    const pixels = Math.ceil(w) * Math.ceil(h)
    if (pixels > this.maxPixels || Math.max(w, h) > 3072) return null
    while (this.map.size && (this.pixels + pixels > this.maxPixels || this.map.size >= this.maxCount)) {
      this.drop(this.map.keys().next().value)
      this.evictions++
    }
    const c = surface(w, h)
    try {
      paint(c.getContext('2d'))
    } catch (err) {
      c.width = c.height = 1
      throw err
    }
    this.map.set(key, c)
    this.pixels += c.width * c.height
    return c
  }
  clear() {
    for (const key of this.map.keys()) this.drop(key)
  }
}
export function zoomBand(z, prev = 'middle') {
  if (prev === 'overview' && z < 0.44) return 'overview'
  if (prev === 'near' && z > 0.75) return 'near'
  return z < 0.36 ? 'overview' : z > 0.88 ? 'near' : 'middle'
}
export class Governor {
  constructor() {
    this.level = 0
    this.slow = 0
    this.fast = 0
    this.last = 0
  }
  sample(ms) {
    if (!ms || ms < 1) return
    this.last += ms
    this.slow = ms > 26 ? this.slow + 1 : Math.max(0, this.slow - 1)
    this.fast = ms < 20 ? this.fast + 1 : 0
    if (this.last < 1200) return
    if (this.slow >= 12 && this.level < 2) {
      this.level++
      this.reset()
    } else if (this.fast >= 150 && this.level > 0) {
      this.level--
      this.reset()
    }
  }
  reset() {
    this.last = this.slow = this.fast = 0
  }
}
// Count terminal 2D paint submissions inside our synchronous render callback only.
// Phaser composite/clear outside that callback and driver/GPU internals are excluded.
let current = null
for (const name of [
  'drawImage',
  'fillRect',
  'strokeRect',
  'fillText',
  'strokeText',
  'fill',
  'stroke',
  'clearRect',
]) {
  const proto = CanvasRenderingContext2D.prototype,
    original = proto[name]
  proto[name] = function (...args) {
    if (current) current[this.canvas === current.canvas ? 'screen' : 'bake']++
    return original.apply(this, args)
  }
}
export function withCounts(canvas, fn) {
  const m = { canvas, screen: 0, bake: 0 }
  current = m
  try {
    fn()
  } finally {
    current = null
  }
  return [m.screen, m.bake]
}
