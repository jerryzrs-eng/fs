import { Stage, columns, stats } from './stage.js'
import { facilities } from './world.js'
const $ = (id) => document.getElementById(id),
  query = new URLSearchParams(location.search)
if (query.has('bench')) document.body.classList.add('bench')
const stage = await Stage.create($('mount'))
const controls = ['layout', 'n', 'floors', 'mode', 'load', 'dpr', 'motion', 'camera', 'adaptive']
function floorMenu() {
  const f = stage.layouts[$('layout').value].floors
  $('floors').replaceChildren(
    ...Array.from({ length: f + 1 }, (_, i) => new Option(i ? String(i) : '全部', String(i))),
  )
}
floorMenu()
function apply() {
  const options = Object.fromEntries(
    controls.map((k) => [
      k,
      k === 'adaptive' ? $(k).checked : ['n', 'floors', 'dpr'].includes(k) ? Number($(k).value) : $(k).value,
    ]),
  )
  stage.setOptions(options)
}
for (const k of controls)
  $(k).onchange = () => {
    if (k === 'layout') floorMenu()
    if (k === 'dpr') {
      stage.quality(+$('dpr').value)
      return
    }
    apply()
  }
$('drawer').onclick = () => $('side').classList.add('open')
$('close').onclick = () => $('side').classList.remove('open')
const setZoom = (z) => {
  const c = stage.cam
  stage.o.camera = 'manual'
  $('camera').value = 'manual'
  stage.camera(c.x, c.y, z)
}
$('plus').onclick = () => setZoom(stage.cam.z * 1.25)
$('minus').onclick = () => setZoom(stage.cam.z / 1.25)
$('fit').onclick = () => {
  setZoom(Math.min(stage.w / ((stage.world.half * 2 + 1) * 120), stage.h / ((stage.world.floors + 1) * 116)))
  stage.camera(60, (stage.world.floors * 0.5 - 0.28) * 116, stage.cam.z)
}
$('edit').onclick = () => {
  const e = stage.change(),
    r = stage.world.site
  setZoom(0.85)
  stage.camera(r.x * 120 + (r.kind === 'lift' ? 60 : r.size * 120), (r.y + 0.5) * 116, 0.85)
  $('status').textContent =
    ['合并完成', '拆除', '建造', '分段建造', '升级'][e.phase] + ' · ' + e.indexMs + ' ms'
}
$('clear').onclick = () => {
  stage.release()
  $('status').textContent = '缓存已回收。可见内容将在下一帧补绘。'
}
function logical(e) {
  const rect = stage.canvas.getBoundingClientRect()
  return matchMedia('(orientation:portrait)').matches
    ? [e.clientY - rect.top, rect.right - e.clientX]
    : [e.clientX - rect.left, e.clientY - rect.top]
}
const pointers = new Map()
let start = null,
  consumed = false
const midpoint = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
  distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
function anchored(from, to, z) {
  const [wx, wy] = stage.point(...from)
  setZoom(z)
  const actual = stage.cam.z
  stage.camera(wx - (to[0] - stage.w / 2) / actual, wy - (to[1] - stage.h / 2) / actual, actual)
}
const canvas = stage.canvas
canvas.onpointerdown = (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return
  canvas.setPointerCapture(e.pointerId)
  const p = logical(e)
  pointers.set(e.pointerId, p)
  if (pointers.size === 1) {
    start = p
    consumed = false
  } else consumed = true
}
canvas.onpointermove = (e) => {
  if (!pointers.has(e.pointerId)) return
  const old = [...pointers.values()],
    last = pointers.get(e.pointerId),
    p = logical(e)
  pointers.set(e.pointerId, p)
  const now = [...pointers.values()]
  if (now.length === 2) {
    anchored(
      midpoint(...old),
      midpoint(...now),
      (stage.cam.z * distance(...now)) / Math.max(1, distance(...old)),
    )
  } else if (now.length === 1 && (consumed || distance(start, p) > 4)) {
    consumed = true
    anchored(last, p, stage.cam.z)
  }
}
canvas.onpointerup = (e) => {
  if (!pointers.has(e.pointerId)) return
  if (!consumed && pointers.size === 1) {
    const hit = stage.hit(...logical(e)),
      r = stage.world.at(hit.x, hit.y)
    $('caption').textContent = r
      ? facilities[r.kind][0] +
        ' · B' +
        (r.y + 1) +
        ' · ' +
        (hit.action === 'collect' ? '领取入口' : r.size + ' 联 / Lv.' + r.level)
      : '地层'
  }
  pointers.delete(e.pointerId)
}
canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
  pointers.delete(e.pointerId)
  consumed = true
}
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault()
    const p = logical(e)
    anchored(p, p, stage.cam.z * Math.exp(-e.deltaY * 0.002))
  },
  { passive: false },
)
$('export').onclick = () => {
  const rows = stage.history.slice(),
    url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              format: 1,
              options: stage.o,
              viewport: [stage.w, stage.h],
              columns,
              rows,
              summary: stats(rows),
              changes: stage.changes,
            },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      ),
    )
  const a = document.createElement('a')
  a.href = url
  a.download = 'ridgepost-scene-frames.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
$('viewResults').onclick = async () => {
  $('records').showModal()
  const host = $('comparison')
  if (host.childElementCount) return
  try {
    const data = await fetch('results/comparison.json').then((r) => r.json())
    const table = document.createElement('table')
    for (const row of [
      ['策略', 'Chromium P95', 'WebKit P95'],
      ...data.map((r) => [r.mode, r.chromium + ' ms', r.webkit + ' ms']),
    ]) {
      const tr = table.insertRow()
      for (const item of row) tr.insertCell().textContent = item
    }
    host.append(table)
  } catch {
    host.textContent = '完成对照实验后可生成测量摘要。'
  }
}
$('dismiss').onclick = () => $('records').close()
$('viewLab').onclick = () => $('records').close()
for (const [path, name] of [
  ['open-baseline', '打开原版 A · 独立本机端口'],
  ['PERFORMANCE.md', '实测对照与长跑记录'],
  ['INTEGRATION.md', '分阶段接入任务书'],
  ['results/official-chromium.json', '正式版 · Chromium'],
  ['results/official-webkit.json', '正式版 · Linux WebKit'],
  ['results/chromium.json.gz', '候选架构 · Chromium 原始数据'],
  ['results/webkit.json.gz', '候选架构 · Linux WebKit 原始数据'],
]) {
  const a = document.createElement('a')
  a.textContent = name
  a.href = path
  $('reportLinks').append(a)
}
const cardNames = ['FPS', 'P95 帧间隔', '可见房间', '可见居民']
for (const title of cardNames) {
  const box = document.createElement('div')
  box.className = 'metric'
  box.innerHTML = '<small></small><strong>—</strong><canvas width="150" height="18"></canvas>'
  box.firstChild.textContent = title
  $('cards').append(box)
}
function chart(c, series) {
  const g = c.getContext('2d')
  g.clearRect(0, 0, c.width, c.height)
  g.strokeStyle = '#adc18c'
  g.lineWidth = 1.5
  const max = Math.max(1, ...series)
  g.beginPath()
  series.forEach((v, i) => {
    const x = (i * c.width) / Math.max(1, series.length - 1),
      y = c.height - 2 - (14 * v) / max
    if (i) g.lineTo(x, y)
    else g.moveTo(x, y)
  })
  g.stroke()
}
function telemetry() {
  const row = stage.lastRow
  if (!row || document.body.classList.contains('bench')) return
  const s = stats(stage.history),
    w = stage.world,
    names = { near: '近景', middle: '中景', overview: '总览' }
  $('summary').textContent = w.floors + ' 层 / ' + w.rooms.length + ' 间设施 / ' + w.actors.length + ' 名居民'
  $('zoomval').textContent = Math.round(stage.cam.z * 100) + '%'
  $('band').textContent = names[row[19]] + ' · 预算 ' + row[15] + ' · ' + stage.o.dpr + '×'
  const display = [
    s.fps.toFixed(1),
    s.p95 + ' ms',
    row[5] + ' / ' + w.rooms.length,
    row[7] + ' / ' + w.actors.length,
  ]
  ;[...$('cards').children].forEach((el, i) => {
    el.children[1].textContent = display[i]
    chart(
      el.lastChild,
      stage.history.slice(-60).map((r) => (i === 0 ? 1000 / Math.max(1, r[0]) : r[[0, 0, 5, 7][i]])),
    )
  })
  const hit = Math.round((100 * row[12]) / (row[12] + row[13] || 1))
  const metrics = {
    'P50 / P95 / P99 ms': [s.p50, s.p95, s.p99].join(' / '),
    '长帧 >33 / 50 / 100 ms': s.long.join(' / ') + ' %',
    '屏幕 / 离屏绘制': row[3] + ' / ' + row[4],
    '裁剪房间 / 居民': row[6] + ' / ' + row[8],
    '纹理 / 命中率': row[9] + ' / ' + hit + '%',
    缓存像素: row[10].toLocaleString(),
    '源图 + 缓存 + 屏幕 RGBA8':
      (((row[10] + row[11] + canvas.width * canvas.height) * 4) / 1048576).toFixed(1) + ' MiB',
    '浏览器 JS 堆': row[23] === null ? '接口不可用' : row[23] + ' MiB',
    '预算特效 / 局部重绘': row[14] + ' / ' + row[2] + ' ms',
    绘制回调: row[1] + ' ms',
  }
  $('metrics').replaceChildren(
    ...Object.entries(metrics).flatMap(([k, v]) => {
      const a = document.createElement('dt'),
        b = document.createElement('dd')
      a.textContent = k
      b.textContent = v
      return [a, b]
    }),
  )
}
setInterval(telemetry, 380)
window.shelterLab = stage
