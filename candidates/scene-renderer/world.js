export const TILE = 120,
  FLOOR = 116
export const facilities = {
  entrance: ['前哨入口', '入口', '#ecc68a'],
  lift: ['电梯井', '梯', '#cfb997'],
  power: ['发电站', '电', '#f6c260'],
  diner: ['餐厅', '餐', '#eb9d78'],
  water: ['净水站', '水', '#7dd4d0'],
  quarters: ['居住区', '居', '#c7b1ca'],
  storageRoom: ['装备仓库', '仓', '#e3c795'],
  strengthRoom: ['力量训练室', 'S', '#db997e'],
  perceptionRoom: ['感知训练室', 'P', '#accfc1'],
  enduranceRoom: ['耐力训练室', 'E', '#b6ce8f'],
  charismaRoom: ['魅力训练室', 'C', '#eab3c7'],
  intelligenceRoom: ['智力训练室', 'I', '#9dbcdf'],
  agilityRoom: ['敏捷训练室', 'A', '#bada95'],
  luckRoom: ['幸运训练室', 'L', '#d2b5e3'],
}
export const width = (r) => (r.kind === 'lift' ? 1 : r.size * 2) * TILE
export const bounds = (r) => ({ x: r.x * TILE, y: r.y * FLOOR, w: width(r), h: FLOOR })
export const intersects = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
export const CHUNK = 480
export function chunkIds(r) {
  const keys = []
  for (let i = Math.floor(r.x / CHUNK); i <= Math.ceil((r.x + r.w) / CHUNK) - 1; i++)
    keys.push(i + ',' + Math.floor(r.y / FLOOR))
  return keys
}
export class Shelter {
  constructor(layout, n, floors) {
    this.floors = Math.min(layout.floors, floors || layout.floors)
    this.half = layout.half
    this.generation = 0
    this.rooms = layout.rooms.filter((r) => r.y < this.floors).map((r) => ({ ...r }))
    this.reindex()
    const edges = this.rooms.filter(
      (r) =>
        r.kind !== 'lift' &&
        r.kind !== 'entrance' &&
        (r.x === -this.half || r.x + width(r) / TILE === this.half + 1),
    )
    this.site =
      edges.sort((a, b) => b.size - a.size || a.y - b.y)[0] ?? this.rooms.find((r) => r.kind === 'power')
    const homes = this.rooms.filter((r) => !['lift', 'entrance'].includes(r.kind) && r !== this.site)
    const central = homes.filter((r) => Math.abs(r.x) < 8 && r.y < 5)
    this.actors = Array.from({ length: n }, (_, i) => {
      const pool = i % 3 && central.length ? central : homes
      const home = pool[(i * 17 + Math.floor(i / 3) * 7) % pool.length]
      const x = home.x * TILE + 32 + ((i * 0.381966) % 1) * (width(home) - 64)
      const shaft = this.rows[home.y]
        .filter(
          (r) =>
            r.kind === 'lift' &&
            this.rows[(home.y + 1) % this.floors]?.some((s) => s.x === r.x && s.kind === 'lift'),
        )
        .sort((a, b) => Math.abs(a.x * TILE - x) - Math.abs(b.x * TILE - x))[0]
      const shaftX = shaft ? shaft.x * TILE + 60 : 60
      const endY = home.y === this.floors - 1 ? Math.max(0, home.y - 1) : home.y + 1
      const dest = this.rows[endY].find(
        (r) => r !== this.site && r.kind !== 'lift' && Math.abs(r.x * TILE - shaftX) < 600,
      )
      const foot = (home.y + 1) * FLOOR - 10,
        other = (endY + 1) * FLOOR - 10
      const endX = dest ? dest.x * TILE + width(dest) / 2 : shaftX
      const legs = [
        [x, foot],
        [shaftX, foot],
        [shaftX, other],
        [endX, other],
      ]
      const lengths = legs.slice(1).map((p, j) => Math.hypot(p[0] - legs[j][0], p[1] - legs[j][1]))
      const left = Math.min(x, shaftX, endX),
        right = Math.max(x, shaftX, endX)
      return {
        id: i,
        home,
        x,
        legs,
        lengths,
        total: lengths.reduce((n, l) => n + l, 0) || 1,
        station: { x: x - 42, y: foot - 68, w: 84, h: 72 },
        pathBounds: {
          x: left - 42,
          y: Math.min(foot, other) - 68,
          w: right - left + 84,
          h: Math.abs(foot - other) + 72,
        },
      }
    })
  }
  reindex() {
    this.rows = Array.from({ length: this.floors }, () => [])
    this.chunks = new Map()
    for (const r of this.rooms) {
      this.rows[r.y].push(r)
      for (const key of chunkIds(bounds(r))) {
        if (!this.chunks.has(key)) this.chunks.set(key, [])
        this.chunks.get(key).push(r)
      }
    }
  }
  visible(box) {
    const found = []
    for (
      let y = Math.max(0, Math.floor(box.y / FLOOR));
      y < Math.min(this.floors, Math.ceil((box.y + box.h) / FLOOR));
      y++
    )
      for (const r of this.rows[y]) if (intersects(box, bounds(r))) found.push(r)
    return found
  }
  at(x, y) {
    return this.rows[Math.floor(y / FLOOR)]?.find((r) => x >= r.x * TILE && x < r.x * TILE + width(r))
  }
  mutate() {
    // Five phases of one construction site. Invalidation covers deleted IDs and both extents.
    const base = this.site,
      step = ++this.generation % 5
    const canUpgrade = ['power', 'diner', 'water', 'quarters', 'storageRoom'].includes(base.kind)
    const before = this.rooms.filter((r) => r.id === base.id || r.id.startsWith(base.id + '/'))
    this.rooms = this.rooms.filter((r) => !before.includes(r))
    let after = []
    if (step === 2) after = [{ ...base, size: 1, level: 1 }]
    if (step === 3 || step === 4)
      after = Array.from({ length: base.size }, (_, i) => ({
        ...base,
        id: base.id + '/' + i,
        x: base.x + 2 * i,
        size: 1,
        level: step === 4 && canUpgrade ? Math.min(3, base.level + 1) : 1,
      }))
    if (step === 0) after = [{ ...base }]
    this.rooms.push(...after)
    this.reindex()
    return { step, before, after }
  }
  actor(a, t, load) {
    const home = a.home,
      foot = (home.y + 1) * FLOOR - 10
    let x = a.x,
      y = foot,
      face = a.id % 2 === 1
    const short = facilities[home.kind][1]
    let action =
      home.kind.endsWith('Room') && short.length === 1 && /[SPECIAL]/.test(short)
        ? 'train-' + short
        : ['power', 'diner', 'water'].includes(home.kind)
          ? home.kind
          : 'guard'
    if (load === 'training') action = 'train-' + 'SPECIAL'[a.id % 7]
    if (load === 'fire' || load === 'mixed') {
      if (a.id % 5 === 2) action = 'fire'
    }
    if (load === 'combat' || (load === 'mixed' && a.id % 5 === 0)) action = 'rifle'
    if ((load === 'travel' || load === 'mixed') && a.id % 4 === 1) {
      const { legs, lengths, total } = a
      const progress = (t * 0.135 + a.id * 83) % (2 * total)
      let dist = progress > total ? 2 * total - progress : progress
      for (let i = 0; i < 3; i++) {
        if (dist <= lengths[i] || i === 2) {
          const f = dist / Math.max(1, lengths[i])
          x = legs[i][0] + (legs[i + 1][0] - legs[i][0]) * f
          y = legs[i][1] + (legs[i + 1][1] - legs[i][1]) * f
          face = legs[i + 1][0] < legs[i][0] !== progress > total
          action = i === 1 ? 'lift' : 'walk'
          break
        }
        dist -= lengths[i]
      }
    }
    return { x, y, id: a.id, action, face }
  }
}
export function hazard(r, load) {
  if (['entrance', 'lift'].includes(r.kind)) return ''
  const i = parseInt(r.id.slice(1), 10)
  if ((load === 'fire' || load === 'mixed') && i % 7 === 4) return 'fire'
  if ((load === 'combat' || load === 'mixed') && i % 6 === 5) return 'combat'
  return ''
}
export const ready = (r) =>
  ['power', 'diner', 'water'].includes(r.kind) && parseInt(r.id.slice(1), 10) % 3 === 1
