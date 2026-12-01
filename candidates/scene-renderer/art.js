import { facilities, width, TILE, FLOOR, hazard, ready } from './world.js'
import { raster } from './people/renderer.js'
export async function plates() {
  const art = {}
  await Promise.all(
    [...Object.keys(facilities), 'earth', 'landscape', 'fire', 'tileback'].map(async (k) => {
      art[k] = (await raster('assets/' + k + '.svg', k === 'landscape' || k === 'earth' ? 1 : 2)).c
    }),
  )
  return art
}
export function structure(g, art, r) {
  const x = r.x * TILE,
    y = r.y * FLOOR,
    w = width(r),
    src = art[r.kind],
    unit = w / r.size,
    trim = Math.round(src.width * 0.042)
  for (let i = 0; i < r.size; i++) {
    const left = i ? trim : 0,
      right = i + 1 < r.size ? trim : 0
    g.drawImage(src, left, 0, src.width - left - right, src.height, x + i * unit, y, unit, FLOOR)
  }
  // Upgrade hardware sits on the wall and follows the structure cache.
  if (r.level > 1) {
    g.fillStyle = '#283b38'
    g.fillRect(x + w - 34, y + 4, 28, 11)
    g.fillStyle = '#d7b672'
    for (let i = 0; i < r.level; i++) g.fillRect(x + w - 31 + i * 7, y + 7, 4, 5)
  }
}
export function device(g, r, t, fine) {
  const x = r.x * TILE,
    y = r.y * FLOOR,
    w = width(r)
  if (r.kind === 'lift') {
    const p = (1 + Math.sin(t * 0.0015 + r.y * 0.7)) * 0.5
    g.fillStyle = '#253c3b'
    g.fillRect(x + 48, y + 45, 24, 33)
    g.fillStyle = '#ab9675'
    g.fillRect(x + 48, y + 45, 12 * (1 - p), 33)
    g.fillRect(x + 72 - 12 * (1 - p), y + 45, 12 * (1 - p), 33)
    g.fillStyle = '#e9d29b'
    g.fillRect(x + 52, y + 40, 16, 2)
    return 1
  }
  const tint = facilities[r.kind][2],
    phase = (t * 0.001 + r.x * 0.28) % 1
  g.fillStyle = tint
  g.fillRect(x + w - 24, y + 31, 4, 2)
  if (fine) {
    g.fillStyle = 'rgba(243,225,173,' + (0.23 + 0.2 * Math.sin(t * 0.003 + r.y)) + ')'
    g.fillRect(x + 13, y + 33, 19, 2)
    g.fillStyle = tint
    g.fillRect(x + 14, y + 37, 3 + Math.abs(phase) * 12, 1.5)
  }
  return fine ? 3 : 1
}
export function incident(g, art, r, type, t, amount, z) {
  const x = r.x * TILE + width(r) * 0.65,
    y = r.y * FLOOR
  const frame = Math.floor(t / 165) % 3
  if (type === 'combat') {
    g.drawImage(art.tileback, (Math.floor(t / 155) % 4) * 128, 192, 128, 96, x - 30, y + 61, 57, 43)
    const bw = Math.max(33, 9 / z),
      bh = Math.max(3, 1 / z)
    g.fillStyle = '#382b26'
    g.fillRect(x - bw / 2, y + 60, bw, bh)
    g.fillStyle = '#f59374'
    g.fillRect(x - bw / 2, y + 60, bw * (0.6 + 0.24 * Math.sin(t * 0.002)), bh)
    if (amount && frame === 1) {
      g.strokeStyle = '#fce2a0'
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(x - 33, y + 76)
      g.lineTo(x - 16, y + 79)
      g.stroke()
      return 1
    }
    return 0
  }
  g.drawImage(art.fire, frame * 96, 0, 96, 128, x - 18, y + 45, 38, 59)
  for (let i = 0; i < amount; i++) {
    const u = (t / 1600 + i * 0.31) % 1
    g.fillStyle = 'rgba(98,95,86,' + (1 - u) * 0.46 + ')'
    g.beginPath()
    g.arc(x + Math.sin(u * 4 + i) * 9, y + 55 - u * 33, 4 + u * 8, 0, Math.PI * 2)
    g.fill()
  }
  return amount
}
export function label(g, r, z, band, load, selected, t) {
  const x = r.x * TILE,
    y = r.y * FLOOR,
    w = width(r),
    type = hazard(r, load)
  const [name, short, tint] = facilities[r.kind]
  const fs = Math.min(FLOOR * 0.75, Math.max(11, 9 / z)),
    brief = band === 'overview' || w * z < 66
  const text = brief ? short : name + (r.size > 1 ? ' ×' + r.size : '')
  const tw = brief ? fs + 10 : text.length * fs + 10
  g.fillStyle = '#152827'
  g.fillRect(x + 5, y + 4, tw, fs + 5)
  g.fillStyle = tint
  g.fillRect(x + 5, y + 4, 2, fs + 5)
  g.fillStyle = '#fff0d6'
  g.font = '600 ' + fs + 'px sans-serif'
  g.fillText(text, x + 10, y + fs + 4)
  if (ready(r) || type) {
    const size = Math.min(FLOOR * 0.47, Math.max(16, 11 / z)),
      ax = x + w - size - 5
    if (ready(r)) {
      g.fillStyle = '#c4db9f'
      g.fillRect(ax, y + FLOOR - size - 8, size, size)
      g.fillStyle = '#22362a'
      g.font = 'bold ' + size * 0.85 + 'px sans-serif'
      g.fillText('+', ax + size * 0.22, y + FLOOR - 10)
    }
    if (type) {
      g.fillStyle = type === 'fire' ? '#e89264' : '#ba8baa'
      g.fillRect(ax, y + 5, size, size)
      g.fillStyle = '#241f25'
      g.font = 'bold ' + size * 0.82 + 'px sans-serif'
      g.fillText(type === 'fire' ? '!' : '×', ax + size * 0.28, y + 5 + size * 0.84)
    }
  }
  if (['power', 'water', 'diner'].includes(r.kind)) {
    g.fillStyle = '#1e302e'
    g.fillRect(x + 8, y + FLOOR - 5, w - 16, 2.5)
    g.fillStyle = tint
    g.fillRect(
      x + 8,
      y + FLOOR - 5,
      (w - 16) * (ready(r) ? 1 : 0.23 + 0.25 * (1 + Math.sin(t / 18000 + r.x))),
      2.5,
    )
  }
  if (selected === r.id) {
    g.strokeStyle = '#fff5af'
    g.lineWidth = 2 / z
    g.strokeRect(x + 2, y + 2, w - 4, FLOOR - 4)
  }
}
