import { knobs, candidate, example, type Config, type Factors } from './config'
import type { simulate } from './engine'
type Run = ReturnType<typeof simulate>
const get = (id: string) => document.getElementById(id)!
const control = (id: string) => get(id) as HTMLInputElement
const select = (id: string) => get(id) as HTMLSelectElement
const button = (id: string) => get(id) as HTMLButtonElement
const value = (id: string) => Number(control(id).value)
const goals = {
  balanced: '均衡发展',
  expansion: '人口扩张',
  safety: '资源安全',
  training: '居民训练',
  equipment: '装备成长',
}
const rhythms = { low: '低活跃 · 1–2 次', normal: '普通 · 3–5 次', high: '高活跃 · 8–12 次' }
const metrics = {
  pop: '人口',
  food: '食物库存',
  water: '饮水库存',
  power: '电力库存',
  credits: '建设券库存',
  earned: '建设券累计收入',
  spent: '建设券累计支出',
  short: '食水电短缺合计（资源小时）',
  items: '装备件数',
}
const cn = (options: Record<string, string>, id: string) => {
  for (const [key, label] of Object.entries(options)) select(id).add(new Option(label, key))
}
cn(goals, 'goal')
cn(rhythms, 'rhythm')
select('rhythm').value = 'normal'
cn(metrics, 'metric')
for (const [key, label] of Object.entries(knobs)) {
  const wrap = document.createElement('label')
  wrap.textContent = label + ' ×'
  const input = document.createElement('input')
  Object.assign(input, {
    type: 'number',
    min: 0.25,
    max: 4,
    step: 0.05,
    value: 1,
    id: key,
    required: true,
  })
  input.oninput = () => {
    select('scheme').value = 'custom'
  }
  wrap.append(input)
  get('knobs').append(wrap)
}
select('scheme').onchange = () => {
  const v = select('scheme').value
  if (v === 'custom') (get('advanced') as HTMLDetailsElement).open = true
  else
    for (const key of Object.keys(knobs) as (keyof Factors)[])
      control(key).value = String(v === 'candidate' ? (candidate[key] ?? 1) : 1)
}
const runs: Run[] = []
const colors = [
  '#a34422',
  '#247563',
  '#344d84',
  '#996d0b',
  '#764882',
  '#226986',
  '#455630',
  '#974f6b',
]
const units = (v: number) =>
  Number.isInteger(v)
    ? v.toLocaleString()
    : v.toLocaleString(undefined, { maximumFractionDigits: 2 })
const name = (r: Run) =>
  [
    goals[r.c.goal],
    r.c.logins ? r.c.logins + ' 次/日' : rhythms[r.c.rhythm].split(' ·')[0],
    r.c.future ? '未来插件' : Object.values(r.c.factors).some((v) => v !== 1) ? '实验倍率' : '原版',
    '种子 ' + r.c.seed,
  ].join(' / ')
function config(): Config {
  const factors: Factors = {}
  if (select('scheme').value === 'custom')
    for (const key of Object.keys(knobs) as (keyof Factors)[]) factors[key] = value(key)
  if (select('scheme').value === 'candidate') Object.assign(factors, candidate)
  return {
    ...example,
    skipFull: select('fullPolicy').value === 'skip',
    goal: select('goal').value as Config['goal'],
    rhythm: select('rhythm').value as Config['rhythm'],
    seed: value('seed'),
    days: value('days'),
    minutes: value('minutes'),
    logins: value('logins'),
    clicks: value('clicks'),
    factors,
    future: select('scheme').value === 'future',
  }
}
let active: Worker | null = null
function stop() {
  active?.terminate()
  active = null
  button('cancel').disabled = true
  button('batch').disabled = false
  button('run').disabled = false
}
function runBatch(batch: boolean, replay?: Config) {
  if (!(get('setup') as HTMLFormElement).reportValidity() || active) return
  const c = replay ?? config()
  const variants = batch
    ? [
        c,
        { ...c, goal: c.goal === 'expansion' ? 'training' : 'expansion' },
        { ...c, factors: Object.keys(c.factors).length ? {} : candidate, future: false },
      ]
    : [c]
  const extra = control('moreSeeds').value.trim()
  const seeds = [
    c.seed,
    ...(batch && extra ? extra.split(/[,，]/).map((x) => Number(x.trim())) : []),
  ]
  if (seeds.length > 3 || seeds.some((s) => !Number.isInteger(s) || s < 0 || s > 4294967295)) {
    get('status').textContent = '额外种子须为最多两个 32 位非负整数'
    return
  }
  const plan = [...new Set(seeds)].flatMap((seed) => variants.map((v) => ({ ...v, seed })))
  const blob = new Blob([(globalThis as any).economyWorkerSource], {
    type: 'application/javascript',
  })
  const url = URL.createObjectURL(blob)
  active = new Worker(url)
  URL.revokeObjectURL(url)
  button('cancel').disabled = false
  button('run').disabled = true
  button('batch').disabled = true
  get('status').textContent = '运行中'
  ;(get('progress') as HTMLProgressElement).value = 0
  active.onmessage = (e) => {
    if (e.data.progress) {
      ;(get('progress') as HTMLProgressElement).value =
        (e.data.i + e.data.day / c.days) / plan.length
      get('status').textContent =
        '实验 ' + (e.data.i + 1) + ' / ' + plan.length + ' · 第 ' + e.data.day + ' 天'
    }
    if (e.data.result) {
      runs.push(e.data.result)
      select('selected').add(
        new Option(runs.length + ' · ' + name(e.data.result), String(runs.length - 1)),
      )
      select('selected').value = String(runs.length - 1)
      refresh()
    }
    if (e.data.done || e.data.error) {
      get('status').textContent = e.data.error || '完成 ' + plan.length + ' 组实验'
      stop()
    }
  }
  active.onerror = (e) => {
    get('status').textContent = e.message
    stop()
  }
  active.postMessage(plan)
}
get('setup').onsubmit = (e) => {
  e.preventDefault()
  runBatch(false)
}
control('restoreConfig').onchange = async () => {
  const file = control('restoreConfig').files?.[0]
  if (!file) return
  try {
    const text = file.name.endsWith('.gz')
      ? await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text()
      : await file.text()
    const data = JSON.parse(text)
    const c = (Array.isArray(data) ? data[0] : data)?.c
    if (!c) throw Error('文件缺少实验配置')
    runBatch(false, c)
  } catch (error) {
    get('status').textContent = String(error)
  }
  control('restoreConfig').value = ''
}
button('batch').onclick = () => runBatch(true)
button('cancel').onclick = () => {
  stop()
  get('status').textContent = '已取消，已完成的实验可继续查看'
}
function table(headers: string[], rows: (string | number)[][]) {
  const t = document.createElement('table'),
    head = t.createTHead().insertRow()
  for (const h of headers) {
    const th = document.createElement('th')
    th.textContent = h
    head.append(th)
  }
  const body = t.createTBody()
  for (const row of rows) {
    const tr = body.insertRow()
    for (const v of row) tr.insertCell().textContent = typeof v === 'number' ? units(v) : v
  }
  return t
}
const dval = (p: Run['daily'][number], k: string) =>
  k === 'earned'
    ? p.ledger.cashIn.credits
    : k === 'spent'
      ? p.ledger.spend.credits
      : k === 'short'
        ? Object.values(p.ledger.shortSeconds).reduce((a, b) => a + b, 0) / 3600
        : k in p.stock
          ? p.stock[k as keyof typeof p.stock]
          : k === 'items'
            ? p.items
            : p.pop
function plot() {
  const canvas = get('chart') as HTMLCanvasElement,
    ctx = canvas.getContext('2d')!,
    w = canvas.clientWidth,
    h = canvas.clientHeight,
    px = devicePixelRatio || 1
  canvas.width = Math.round(w * px)
  canvas.height = Math.round(h * px)
  ctx.scale(px, px)
  if (!w) return
  const key = select('metric').value,
    max = Math.max(1, ...runs.flatMap((r) => r.daily.map((d) => dval(d, key)))),
    days = Math.max(1, ...runs.map((r) => r.c.days))
  const x = (d: number) => 60 + ((d - 1) / Math.max(1, days - 1)) * (w - 82),
    y = (v: number) => h - 30 - (v / max) * (h - 50)
  ctx.font = '12px system-ui'
  ctx.strokeStyle = '#d5dace'
  ctx.fillStyle = '#415448'
  for (let i = 0; i <= 4; i++) {
    const v = (max * i) / 4
    ctx.beginPath()
    ctx.moveTo(58, y(v))
    ctx.lineTo(w - 12, y(v))
    ctx.stroke()
    ctx.fillText(units(Math.round(v * 10) / 10), 2, y(v) + 4)
  }
  ctx.fillText('第 1 天', 52, h - 5)
  if (days > 1) ctx.fillText('第 ' + days + ' 天', w - 58, h - 5)
  const legend = get('legend')
  legend.replaceChildren()
  runs.forEach((r, i) => {
    ctx.strokeStyle = ctx.fillStyle = colors[i % colors.length]
    ctx.lineWidth = 2.5
    ctx.beginPath()
    r.daily.forEach((p, k) =>
      k ? ctx.lineTo(x(p.day), y(dval(p, key))) : ctx.moveTo(x(p.day), y(dval(p, key))),
    )
    ctx.stroke()
    const last = r.daily.at(-1)!
    ctx.beginPath()
    ctx.arc(x(last.day), y(dval(last, key)), 3, 0, Math.PI * 2)
    ctx.fill()
    const span = document.createElement('span'),
      swatch = document.createElement('i')
    swatch.className = 'swatch'
    swatch.style.background = colors[i % colors.length]
    span.append(swatch, String(i + 1) + ' · ' + name(r))
    legend.append(span)
  })
}
function refresh() {
  const r = runs[value('selected')]
  select('checkpoint').replaceChildren()
  if (r)
    for (const p of r.checkpoints)
      select('checkpoint').add(new Option('第 ' + p.day + ' 天', String(p.day)))
  if (r) select('checkpoint').value = String(r.c.days)
  get('compare').replaceWith(
    Object.assign(
      table(
        ['实验', '天数', '人口 / 床位', '食物', '水', '电', '建设券', '火情'],
        runs.map((r, i) => {
          const p = r.daily.at(-1)!
          return [
            i + 1,
            p.day,
            p.pop + ' / ' + p.beds,
            p.stock.food,
            p.stock.water,
            p.stock.power,
            p.stock.credits,
            p.ledger.fires,
          ]
        }),
      ),
      { id: 'compare' },
    ),
  )
  plot()
  detail()
}
const roomNames: Record<string, string> = {
  entrance: '入口',
  lift: '电梯',
  power: '发电站',
  water: '净水站',
  quarters: '居住区',
  storageRoom: '装备仓库',
  diner: '餐厅',
  strengthRoom: '力量训练室',
  perceptionRoom: '感知训练室',
  agilityRoom: '敏捷训练室',
  intelligenceRoom: '智力训练室',
  enduranceRoom: '耐力训练室',
  charismaRoom: '魅力训练室',
  luckRoom: '幸运训练室',
}
function detail() {
  for (const id of ['detail', 'stats', 'buildings', 'economy', 'events']) get(id).replaceChildren()
  const r = runs[value('selected')]
  if (!r) return
  const p = r.checkpoints.find((p) => p.day === value('checkpoint'))!,
    l = p.ledger
  get('detail').textContent =
    '历史人口峰值 ' +
    p.peak +
    ' · 床位利用率 ' +
    units((100 * p.pop) / p.beds) +
    '% · 累计在线 ' +
    units(l.online / 3600) +
    ' 小时 · 停滞 ' +
    l.stagnantDays +
    ' 天'
  const parameters = document.createElement('p')
  parameters.textContent =
    '种子 ' +
    r.c.seed +
    ' · ' +
    r.c.minutes +
    ' 分钟/次 · 每半分钟 ' +
    r.c.clicks +
    ' 次操作 · ' +
    (r.c.skipFull ? '库满九成暂缓' : '收取全部批次') +
    ' · 倍率 ' +
    (Object.entries(r.c.factors)
      .filter(([, v]) => v !== 1)
      .map(([k, v]) => knobs[k as keyof Factors] + ' ×' + v)
      .join('、') || '全部 ×1')
  get('detail').append(parameters)
  get('buildings').append(
    table(
      ['设施', '解锁 / 天', '房间', '一级 / 二级 / 三级单元', '在岗'],
      Object.keys(roomNames).map((k) => [
        roomNames[k],
        k === 'entrance'
          ? '初始'
          : r.unlocks[k] < p.day * 86400
            ? units(r.unlocks[k] / 86400)
            : '尚未解锁',
        p.rooms[k]?.rooms ?? 0,
        p.rooms[k]?.levels.join(' / ') ?? '—',
        p.rooms[k]?.staff ?? 0,
      ]),
    ),
  )
  get('stats').append(
    table(
      ['生产', '待命', '训练', '配对', '儿童', '孕妇（可重叠）'],
      [[p.jobs.work, p.jobs.standby, p.jobs.training, p.jobs.pairing, p.jobs.child, p.pregnant]],
    ),
    table(
      ['属性', '点数', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
      Object.entries(p.attrs).flatMap(([k, v]) => [
        [k, '基础', ...v.base.slice(1)],
        [k, '有效', ...v.effective.slice(1)],
      ]),
    ),
  )
  get('economy').append(
    table(
      ['资源', '入账', '行动支出', '时间消耗', '满库溢出', '短缺次数', '短缺小时'],
      (['power', 'food', 'water', 'credits'] as const).map((k, i) => [
        ['电力', '食物', '饮水', '建设券'][i],
        l.cashIn[k],
        l.spend[k],
        l.drained[k],
        l.overflow[k],
        l.episodes[k],
        l.shortSeconds[k] / 3600,
      ]),
    ),
  )
  get('economy').append(
    '装备 ' +
      p.owned +
      ' 件 · 库中 ' +
      p.store.used +
      ' / ' +
      p.store.capacity +
      ' · 穿戴居民 ' +
      p.holders +
      ' · 普 / 稀 / 传 ' +
      [p.gear.common, p.gear.rare, p.gear.legendary].join(' / ') +
      ' · 订领支出 ' +
      (p.costs.orderItem ?? 0) +
      ' 券。',
  )
  if (p.future)
    get('economy').append(
      table(
        [
          '未来插件 · 外勤次数',
          '离岗人时',
          '耗药',
          '外勤与入侵净券',
          '等价替代支出',
          '外袭 / 撤走',
        ],
        [
          [
            p.future.trips,
            p.future.awayHours,
            p.future.used,
            p.future.cash,
            p.future.avoidedCost,
            p.future.raids + ' / ' + p.future.escapes,
          ],
        ],
      ),
    )
  const until = p.day * 86400,
    pre = document.createElement('pre')
  pre.textContent = [
    ...r.events
      .filter((v) => v.t < until)
      .slice(-20)
      .map((v) => v.t + ' 秒 · ' + v.text),
    ...r.actions
      .filter((v) => v[0] < until)
      .slice(-10)
      .map((v) => v[0] + ' 秒 · ' + v[1].type + ' · ' + v[3]),
  ].join('\n')
  get('events').append(
    table(
      ['受阻原因（含策略跳过）', '累计次数'],
      Object.entries(p.failures).sort((a, b) => b[1] - a[1]),
    ),
    pre,
  )
}
select('selected').onchange = refresh
select('checkpoint').onchange = detail
select('metric').onchange = plot
window.addEventListener('resize', plot)
button('replay').onclick = () => {
  const r = runs[value('selected')]
  if (r) runBatch(false, r.c)
}
button('clear').onclick = () => {
  runs.length = 0
  select('selected').replaceChildren()
  refresh()
}
function download(kind: string) {
  if (!runs.length) return
  let data = '',
    mime = 'text/plain'
  if (kind === 'json') {
    data = JSON.stringify(runs)
    mime = 'application/json'
  }
  if (kind === 'csv') {
    data =
      'run,goal,rhythm,seed,day,onlineSec,pop,beds,food,water,power,credits,earned,spent,foodShortSec,waterShortSec,powerShortSec,items,fires\n'
    for (const [i, r] of runs.entries())
      for (const p of r.daily)
        data +=
          [
            i + 1,
            r.c.goal,
            r.c.rhythm,
            r.c.seed,
            p.day,
            p.ledger.online,
            p.pop,
            p.beds,
            p.stock.food,
            p.stock.water,
            p.stock.power,
            p.stock.credits,
            p.ledger.cashIn.credits,
            p.ledger.spend.credits,
            p.ledger.shortSeconds.food,
            p.ledger.shortSeconds.water,
            p.ledger.shortSeconds.power,
            p.items,
            p.ledger.fires,
          ].join(',') + '\n'
    mime = 'text/csv'
  }
  if (kind === 'md') {
    data = '# 岚谷前哨经营对照报告\n\n基线 4a5f20f。检查点为下一日登录前，短缺只计正式扣费秒。\n'
    for (const r of runs) {
      const p = r.checkpoints.at(-1)!
      data +=
        '\n## ' +
        name(r) +
        '\n\n参数 ' +
        JSON.stringify(r.c) +
        '\n\n第 ' +
        p.day +
        ' 天人口 ' +
        p.pop +
        '，建设券 ' +
        p.stock.credits +
        '，收入 ' +
        p.ledger.cashIn.credits +
        '，支出 ' +
        p.ledger.spend.credits +
        '，累计火情 ' +
        p.ledger.fires +
        '。\n\n人口节点（秒） ' +
        JSON.stringify(r.milestones) +
        '\n\n装备品质 ' +
        JSON.stringify(p.gear) +
        '\n\n操作受阻 ' +
        JSON.stringify(p.failures) +
        '\n'
      if (p.future) data += '\n未来插件独立台账 ' + JSON.stringify(p.future) + '\n'
    }
  }
  const a = document.createElement('a'),
    url = URL.createObjectURL(new Blob([data], { type: mime + ';charset=utf-8' }))
  a.href = url
  a.download = 'ridgepost-economy.' + kind
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
for (const [id, kind] of [
  ['json', 'json'],
  ['csv', 'csv'],
  ['report', 'md'],
])
  button(id).onclick = () => download(kind)
runBatch(false)
