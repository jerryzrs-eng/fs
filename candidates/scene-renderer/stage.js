import { Shelter, TILE, FLOOR, CHUNK, bounds, intersects, chunkIds, hazard, width, ready } from './world.js'
import { SurfacePool, surface, zoomBand, Governor, withCounts } from './cache.js'
import { plates, structure, device, incident, label } from './art.js'
import { Renderer, preset, FOOT, W, H } from './people/renderer.js'
import { ACTIONS } from './people/actions.js'
export const defaults = {
  mode: 'D',
  layout: 'medium',
  floors: 0,
  n: 32,
  dpr: 2,
  load: 'mixed',
  motion: 'system',
  camera: 'manual',
  adaptive: true,
  zoom: 0.68,
}
export const columns = [
  'intervalMs',
  'cpuMs',
  'dirtyMs',
  'screenDraw',
  'cacheDraw',
  'rooms',
  'culledRooms',
  'people',
  'culledPeople',
  'textures',
  'cachePixels',
  'sourcePixels',
  'hits',
  'misses',
  'fx',
  'budgetTier',
  'evictions',
  'generated',
  'zoom',
  'lod',
  'sceneHits',
  'sceneMisses',
  'scenePixels',
  'heapMiB',
]
const round = (v) => Math.round(v * 100) / 100
export function stats(data) {
  const v = data
      .map((r) => r[0])
      .filter((n) => n > 0)
      .sort((a, b) => a - b),
    p = (q) => v[Math.ceil(v.length * q) - 1] || 0
  return {
    fps: round((1000 * v.length) / (v.reduce((sum, x) => sum + x, 0) || 1)),
    p50: p(0.5),
    p95: p(0.95),
    p99: p(0.99),
    long: [33, 50, 100].map((x) => round((100 * v.filter((n) => n > x).length) / (v.length || 1))),
  }
}
export class Stage {
  static async create(parent) {
    const s = new Stage(),
      [art, cat, layouts] = await Promise.all([
        plates(),
        fetch('people/catalog.json').then((r) => r.json()),
        fetch('fixtures.json').then((r) => r.json()),
      ])
    Object.assign(s, {
      art,
      cat,
      layouts,
      parent,
      pool: new SurfacePool(4 * 1024 * 1024, 144),
      poses: new SurfacePool(2 * 1024 * 1024, 240),
      history: [],
      changes: [],
      paused: false,
      epoch: 0,
    })
    s.rig = new Renderer(cat, 2)
    await s.rig.prepare('B')
    s.sourcePixels = Object.values(art).reduce((a, c) => a + c.width * c.height, 0) + s.rig.stats().bytes / 4
    s.appearances = Array.from({ length: 96 }, (_, i) => {
      const p = preset(cat, i % cat.looks.length)
      return {
        ...p,
        coat: cat.coats[(i * 11) % cat.coats.length].id,
        weapon: cat.weapons[(i * 13) % cat.weapons.length].id,
        trousers: i % 3,
        skin: i % 6,
      }
    })
    await new Promise((resolve) => {
      s.game = new Phaser.Game({
        type: Phaser.CANVAS,
        parent,
        width: 320,
        height: 180,
        banner: false,
        audio: { noAudio: true },
        render: { antialias: true },
        fps: { target: 60 },
        scene: {
          create() {
            const layer = new Phaser.GameObjects.GameObject(this, 'ShelterLayers')
            layer.renderCanvas = (renderer) => {
              if (s.o && !s.paused && !document.hidden) s.frame(renderer.currentContext)
            }
            this.add.existing(layer)
            resolve()
          },
        },
      })
    })
    s.canvas = s.game.canvas
    s.configure(defaults)
    s.resizeObserver = new ResizeObserver(() => s.resize())
    s.resizeObserver.observe(parent)
    s.system = matchMedia('(prefers-reduced-motion: reduce)')
    s.lifecycle = (hidden) => {
      s.paused = hidden
      s.last = null
      s.governor.reset()
      if (hidden) {
        s.release()
        s.game.loop.sleep()
      } else {
        s.game.loop.wake()
        s.resize()
      }
    }
    document.addEventListener('visibilitychange', () => s.lifecycle(document.hidden))
    window.addEventListener('pagehide', () => s.lifecycle(true))
    window.addEventListener('pageshow', () => s.lifecycle(false))
    return s
  }
  release() {
    this.pool.clear()
    this.poses.clear()
    if (this.back) this.back.width = this.back.height = 1
    this.back = null
    this.backKey = null
  }
  configure(options = {}) {
    this.o = { ...defaults, ...options }
    this.world = new Shelter(this.layouts[this.o.layout], this.o.n, this.o.floors)
    this.time = 0
    this.last = null
    this.selected = null
    this.epoch = 0
    this.history = []
    this.changes = []
    this.governor = new Governor()
    this.cam = { x: 85, y: Math.min(180, (this.world.floors * FLOOR) / 2) - 42, z: this.o.zoom }
    this.band = zoomBand(this.cam.z)
    this.release()
    this.resize()
    this.recording = null
    this.lastRow = null
  }
  setOptions(next) {
    if (['layout', 'floors', 'n'].some((k) => next[k] !== this.o[k])) {
      this.configure({ ...next, zoom: this.cam.z })
      return
    }
    if (next.mode !== this.o.mode) {
      this.release()
      this.governor = new Governor()
    }
    if (next.dpr !== this.o.dpr) this.quality(next.dpr)
    Object.assign(this.o, next)
  }
  resize() {
    const w = Math.max(1, this.parent.clientWidth),
      h = Math.max(1, this.parent.clientHeight),
      d = this.o.dpr
    if (this.w === w && this.h === h && this.canvas.width === w * d && this.canvas.height === h * d) return
    this.w = w
    this.h = h
    this.game.scale.resize(w * d, h * d)
    this.canvas.style.width = w + 'px'
    this.canvas.style.height = h + 'px'
    this.backKey = null
  }
  quality(d) {
    this.o.dpr = d
    this.release()
    this.resize()
  }
  view() {
    const { x, y, z } = this.cam
    return { x: x - this.w / (2 * z), y: y - this.h / (2 * z), w: this.w / z, h: this.h / z }
  }
  point(px, py) {
    const v = this.view()
    return [v.x + px / this.cam.z, v.y + py / this.cam.z]
  }
  camera(x, y, z) {
    this.cam = {
      x: Math.max(-this.world.half * TILE, Math.min((this.world.half + 1) * TILE, x)),
      y: Math.max(-60, Math.min(this.world.floors * FLOOR, y)),
      z: Math.max(0.09, Math.min(1.8, z)),
    }
  }
  hit(px, py) {
    const [x, y] = this.point(px, py),
      r = this.world.at(x, y)
    let action = 'room'
    if (
      r &&
      ready(r) &&
      x > r.x * TILE + width(r) - Math.max(30, 24 / this.cam.z) &&
      y > (r.y + 1) * FLOOR - Math.max(36, 24 / this.cam.z)
    )
      action = 'collect'
    this.selected = r?.id ?? null
    this.selection = { id: this.selected, action: r ? action : null, x, y }
    return this.selection
  }
  change() {
    const now = performance.now(),
      evt = this.world.mutate()
    return this.invalidate(evt, now)
  }
  applyTopology(evt) {
    // A committed transaction carries BOTH footprints, including IDs removed by a merge.
    const now = performance.now(),
      world = this.world,
      ids = new Set(evt.before.map((r) => r.id))
    const fields = ['id', 'x', 'y', 'kind', 'level', 'size']
    for (const old of evt.before) {
      const current = world.rooms.find((r) => r.id === old.id)
      if (!current || fields.some((k) => current[k] !== old[k])) throw Error('过期的建筑快照')
    }
    const retained = world.rooms.filter((r) => !ids.has(r.id)),
      occupied = new Set(retained.map((r) => r.id))
    for (const next of evt.after) {
      if (occupied.has(next.id)) throw Error('重复的建筑编号')
      occupied.add(next.id)
    }
    world.rooms = retained.concat(evt.after.map((r) => ({ ...r })))
    world.reindex()
    return this.invalidate(evt, now)
  }
  invalidate(evt, now) {
    for (const r of [...evt.before, ...evt.after]) {
      this.pool.drop('room/' + r.id)
      for (const k of chunkIds(bounds(r))) this.pool.drop('chunk/' + k)
    }
    this.backKey = null
    const record = {
      phase: evt.step,
      idsBefore: evt.before.map((r) => r.id),
      idsAfter: evt.after.map((r) => r.id),
      indexMs: round(performance.now() - now),
    }
    this.changes.push(record)
    if (this.changes.length > 128) this.changes.shift()
    return record
  }
  updateCamera(t) {
    const { camera } = this.o
    if (camera === 'manual') return
    const fast = camera === 'fast',
      p = t / (fast ? 1400 : 5200)
    this.camera(
      Math.sin(p) * this.world.half * TILE * 0.64,
      (0.43 + 0.34 * Math.sin(p * 0.8)) * this.world.floors * FLOOR,
      0.55 + 0.32 * Math.sin(p * 1.3),
    )
  }
  frame(g) {
    const start = performance.now(),
      dt = this.last == null ? 0 : start - this.last
    this.last = start
    this.time += this.fixedStep ?? dt
    if (this.overrideTime != null) this.time = this.overrideTime
    const t = this.time,
      o = this.o,
      world = this.world
    const event = Math.floor(t / 1600)
    if (event !== this.epoch) {
      this.epoch = event
      if (['mixed', 'construction'].includes(o.load)) this.change()
    }
    this.updateCamera(t)
    this.band = zoomBand(this.cam.z, this.band)
    if (o.mode === 'D' && o.adaptive) this.governor.sample(dt)
    const band = o.mode === 'D' ? this.band : 'near',
      tier = o.mode === 'D' && o.adaptive ? this.governor.level : 0
    const v = this.view(),
      z = this.cam.z,
      visible = o.mode === 'D' ? world.visible(v) : world.rooms.filter((r) => intersects(bounds(r), v))
    const motion = o.motion === 'on' || (o.motion === 'system' && !this.system?.matches)
    const anim = motion ? t : 0
    const m = {
      dirty: 0,
      hits: 0,
      misses: 0,
      sceneHits: 0,
      sceneMisses: 0,
      people: 0,
      fx: 0,
      generate: 0,
      poseBuild: 0,
    }
    const [screen, bakes] = withCounts(g.canvas, () => {
      const d = o.dpr
      g.save()
      g.setTransform(d, 0, 0, d, 0, 0)
      g.fillStyle = '#2c3936'
      g.fillRect(0, 0, this.w, this.h)
      g.scale(z, z)
      g.translate(-v.x, -v.y)
      this.terrain(g, v)
      this.staticLayer(g, visible, v, band, tier, m)
      const budget = o.mode === 'D' ? [80, 42, 18][tier] * (band === 'overview' ? 0.45 : 1) : Infinity
      for (const r of visible) {
        const fine = band === 'near' && tier < 2 && motion
        const cost = r.kind === 'lift' || !fine ? 1 : 3
        if ((band !== 'overview' || r.kind === 'lift') && m.fx + cost <= budget)
          m.fx += device(g, r, anim, fine)
      }
      for (const a of world.actors) {
        if (o.mode === 'D') {
          const travelling = (o.load === 'travel' || o.load === 'mixed') && a.id % 4 === 1
          if (!intersects(travelling ? a.pathBounds : a.station, v)) continue
        }
        const pose = world.actor(a, t, o.load)
        if (!intersects({ x: pose.x - 42, y: pose.y - 68, w: 84, h: 72 }, v)) continue
        this.drawPerson(g, pose, t, anim, band, tier, m)
        m.people++
      }
      for (const r of visible) {
        const type = hazard(r, o.load)
        if (type) {
          const amount = Math.max(0, Math.min(budget - m.fx, band === 'near' ? 4 : band === 'middle' ? 2 : 0))
          m.fx += incident(g, this.art, r, type, anim, motion ? amount : 0, z)
        }
        label(g, r, z, band, o.load, this.selected, t)
      }
      g.restore()
    })
    const backPix = this.back ? this.back.width * this.back.height : 0
    const pixels = this.pool.pixels + this.poses.pixels + backPix
    this.lastRow = [
      round(dt),
      round(performance.now() - start),
      round(m.dirty),
      screen,
      bakes,
      visible.length,
      world.rooms.length - visible.length,
      m.people,
      world.actors.length - m.people,
      Object.keys(this.art).length + 1 + this.pool.map.size + this.poses.map.size + (this.back ? 1 : 0),
      pixels,
      this.sourcePixels,
      m.hits,
      m.misses,
      m.fx,
      tier,
      this.pool.evictions + this.poses.evictions,
      m.generate,
      round(z),
      band,
      m.sceneHits,
      m.sceneMisses,
      this.pool.pixels + backPix,
      performance.memory ? round(performance.memory.usedJSHeapSize / 1048576) : null,
    ]
    this.history.push(this.lastRow)
    if (this.history.length > 360) this.history.shift()
    if (this.recording && dt > 0) {
      this.recording.rows.push(this.lastRow)
      if (this.recording.rows.length >= this.recording.n) {
        const rec = this.recording
        this.recording = null
        rec.done(rec.rows)
      }
    }
  }
  terrain(g, v) {
    const left = Math.floor(v.x / 512) * 512,
      ground = Math.max(0, Math.floor(v.y / 384) * 384)
    for (let x = left; x < v.x + v.w; x += 512)
      for (let y = ground; y < v.y + v.h; y += 384) g.drawImage(this.art.earth, x, y, 512, 384)
    if (v.y < 0) {
      // The original panorama contains mirrored wings. Fit its central valley once to the horizon.
      const sky = this.art.landscape,
        sw = 1920,
        sh = 440
      const h = Math.max(300, -v.y + 2, (v.w * 1.08 * sh) / sw),
        w = (h * sw) / sh
      const slack = (w - v.w) / 2,
        drift = Math.tanh(this.cam.x / 2200) * slack * 0.6
      g.drawImage(sky, 800, 0, sw, sh, v.x - slack - drift, -h, w, h)
    }
  }
  staticLayer(g, visible, v, band, tier, m) {
    const { mode, dpr } = this.o,
      z = this.cam.z
    if (mode === 'A') {
      const key = [v.x, v.y, z, this.w, this.h, dpr].join('/')
      if (key !== this.backKey) {
        const start = performance.now()
        if (!this.back || this.back.width !== this.w * dpr || this.back.height !== this.h * dpr) {
          if (this.back) this.back.width = this.back.height = 1
          this.back = surface(this.w * dpr, this.h * dpr)
        }
        const q = this.back.getContext('2d')
        q.setTransform(1, 0, 0, 1, 0, 0)
        q.clearRect(0, 0, this.back.width, this.back.height)
        q.setTransform(z * dpr, 0, 0, z * dpr, -v.x * z * dpr, -v.y * z * dpr)
        visible.forEach((r) => structure(q, this.art, r))
        this.backKey = key
        m.dirty += performance.now() - start
        m.misses++
        m.sceneMisses++
        m.generate++
      } else {
        m.hits++
        m.sceneHits++
      }
      g.drawImage(this.back, v.x, v.y, v.w, v.h)
      return
    }
    const scale = mode === 'D' ? (band === 'near' ? Math.min(2, dpr) : 1) : dpr
    if (this.cacheScale !== scale) {
      this.pool.clear()
      this.cacheScale = scale
    }
    const chunks = mode !== 'B',
      targets = []
    if (chunks) {
      const ids = new Set()
      for (const r of visible) for (const key of chunkIds(bounds(r))) ids.add(key)
      for (const key of ids) {
        const [i, y] = key.split(',').map(Number),
          box = { x: i * CHUNK, y: y * FLOOR, w: CHUNK, h: FLOOR }
        if (intersects(v, box)) targets.push({ key: 'chunk/' + key, box, rooms: this.world.chunks.get(key) })
      }
      if (mode === 'D')
        targets.sort(
          (a, b) =>
            Math.abs(a.box.x + CHUNK / 2 - this.cam.x) +
            Math.abs(a.box.y - this.cam.y) -
            Math.abs(b.box.x + CHUNK / 2 - this.cam.x) -
            Math.abs(b.box.y - this.cam.y),
        )
    } else for (const r of visible) targets.push({ key: 'room/' + r.id, box: bounds(r), rooms: [r] })
    const quota = mode === 'D' ? [3, 2, 1][tier] : Infinity
    for (const { key, box, rooms } of targets) {
      let c = this.pool.lookup(key)
      if (c) {
        m.hits++
        m.sceneHits++
      } else {
        m.misses++
        m.sceneMisses++
        if (m.generate < quota) {
          const stamp = performance.now()
          c = this.pool.acquire(key, box.w * scale, box.h * scale, (q) => {
            q.setTransform(scale, 0, 0, scale, -box.x * scale, -box.y * scale)
            rooms.forEach((r) => structure(q, this.art, r))
          })
          m.dirty += performance.now() - stamp
          if (c) m.generate++
        }
      }
      if (c) g.drawImage(c, box.x, box.y, box.w, box.h)
      else {
        g.save()
        g.beginPath()
        g.rect(box.x, box.y, box.w, box.h)
        g.clip()
        rooms.forEach((r) => structure(g, this.art, r))
        g.restore()
      }
    }
  }
  drawPerson(g, p, t, anim, band, tier, m) {
    const equip = ['mixed', 'wardrobe'].includes(this.o.load) ? Math.floor(t / 950) : 0
    const idx = (p.id + equip) % this.appearances.length,
      app = this.appearances[idx]
    const hz = Math.min(ACTIONS[p.action].fps, band === 'overview' ? 2 : band === 'middle' || tier ? 4 : 10)
    const frame = anim === 0 ? 0 : Math.floor((anim * hz) / 1000 + p.id) % 4
    const scale = band === 'near' ? Math.min(2, this.o.dpr) : 1
    const key = [idx, p.action, frame, scale].join('/')
    let c = this.poses.lookup(key)
    if (c) m.hits++
    else {
      m.misses++
      if (m.poseBuild < 4) {
        c = this.poses.acquire(key, W * scale, H * scale, (q) => {
          q.scale(scale, scale)
          q.translate(...FOOT)
          this.rig.draw(q, app, p.action, frame, false, 'B')
        })
        m.poseBuild++
      }
    }
    g.save()
    g.translate(p.x, p.y)
    g.scale(p.face ? -1 : 1, 1)
    if (c) g.drawImage(c, -FOOT[0], -FOOT[1], W, H)
    else this.rig.draw(g, app, p.action, frame, false, 'B')
    if (p.action === 'rifle') {
      const bw = Math.max(22, 8 / this.cam.z),
        bh = Math.max(2, 1 / this.cam.z)
      g.fillStyle = '#283933'
      g.fillRect(-bw / 2, -56, bw, bh)
      g.fillStyle = '#c4df9e'
      g.fillRect(-bw / 2, -56, bw * (0.68 + 0.18 * Math.sin(t / 900 + p.id)), bh)
    }
    g.restore()
  }
  measure(n = 120) {
    if (this.recording) throw Error('采样正在进行')
    return new Promise((done) => (this.recording = { rows: [], n, done }))
  }
}
