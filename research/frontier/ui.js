/* Browser adapter for the independent research model. */
const el = (id) => document.getElementById(id)
function field(root, title, key, value, min, max, choices) {
  const label = document.createElement('label')
  label.textContent = title
  const input = document.createElement(choices ? 'select' : 'input')
  if (choices) choices.forEach((s, n) => input.add(new Option(s, n)))
  else Object.assign(input, { type: 'number', min, max, required: true })
  input.id = key
  input.value = value
  label.append(input)
  el(root).append(label)
}
const n = (id) => Number(el(id).value)
field('profile', '随机种子', 'seed', 731, 0, 4294967295)
field('profile', '武器', 'weapon', 1, 0, 3, ['徒手', '信标短铳', '弧光巡守铳', '长明辉光器'])
field('profile', '服装', 'outfit', 0, 0, 3, ['便服', '工作手套', '勘探夹克', '岚谷巡守披风'])
for (const [id, label, v, max] of [
  ['hp', '当前 HP', 100, 300],
  ['maxHP', '最大 HP', 100, 300],
  ['meds', '医疗包', 2, 8],
  ['limit', '出发时限（分）', 120, 480],
])
  field('profile', label, id, v, id === 'meds' ? 0 : 1, max)
for (const [i, key] of [...Frontier.stats].entries())
  field(
    'attributes',
    key + ' ' + ['力量', '感知', '耐力', '魅力', '智力', '敏捷', '幸运'][i],
    key,
    2,
    1,
    10,
  )
for (const [id, label, v, min, max] of [
  ['danger', '基础遭遇率 %', 47, 0, 85],
  ['find', '基础掉落率 %', 2, 0, 50],
  ['bag', '基础背包', 4, 1, 12],
  ['healAt', '用药血线 %', 45, 1, 99],
])
  field('rules', label, id, v, min, max)
const trips = [],
  seeds = [],
  departures = []
const phases = { out: '探索', back: '返程', dead: '失联', gate: '入口待领', claimed: '已领取' }
let wallet = 460,
  time = 0,
  since = Date.now(),
  carry = 0,
  sequence = 0
function dispatch(e) {
  e.preventDefault()
  if (n('hp') > n('maxHP')) {
    el('hp').setCustomValidity('当前 HP 超过最大值')
    el('hp').reportValidity()
    el('hp').setCustomValidity('')
    return
  }
  sync()
  const block = Frontier.dispatchBlock(
    time,
    departures,
    trips.map((t) => t.phase),
    wallet,
  )
  el('message').textContent = block
  if (block) return
  const p = {
    attributes: [...Frontier.stats].map(n),
    weapon: n('weapon'),
    outfit: n('outfit'),
    hp: n('hp'),
    maxHP: n('maxHP'),
    meds: n('meds'),
    limit: n('limit'),
  }
  const rules = {
    danger: n('danger') / 100,
    find: n('find') / 100,
    bag: n('bag'),
    healAt: n('healAt'),
  }
  wallet -= Frontier.rationCost
  seeds.push(n('seed'))
  departures.push(time)
  trips.push(new Frontier.Trip(p, rules, n('seed'), sequence++))
  render()
}
function render() {
  save()
  el('roster').replaceChildren()
  let used = 0,
    dead = 0,
    credits = 0,
    closed = 0,
    worth = 0
  const counts = [0, 0, 0],
    events = []
  trips.forEach((t, id) => {
    const card = document.createElement('div')
    card.className = 'card'
    card.textContent =
      '#' +
      (id + 1) +
      ' · ' +
      phases[t.phase] +
      ' · HP ' +
      t.hp +
      '/' +
      t.p.maxHP +
      ' · 药 ' +
      t.meds +
      ' · 背包 ' +
      t.items.length +
      '/' +
      t.capacity +
      ' · ' +
      t.credits +
      ' 券' +
      (t.phase === 'back' ? ' · 距返回 ' + t.eta + ' 分' : '')
    for (const [phase, label, action] of [
      ['out', '召回', 'recall'],
      ['gate', '领取', 'claim'],
      ['dead', '救援', 'rescue'],
    ])
      if (t.phase === phase) {
        const b = document.createElement('button')
        b.textContent = label
        b.onclick = () => {
          sync()
          if (action === 'claim') {
            if (t.claim()) wallet += t.credits
          } else t[action]()
          render()
        }
        card.append(b)
      }
    el('roster').append(card)
    used += t.used
    dead += Number(t.phase === 'dead' || t.rescued)
    closed += Number(t.phase !== 'out')
    if (t.phase === 'claimed') {
      credits += t.credits
      t.items.forEach((i) => {
        counts[i.tier]++
        worth += Frontier.value(i)
      })
    }
    t.log.forEach((s, k) => events.push({ at: departures[id] + parseInt(s), id, k, s }))
  })
  el('summary').textContent =
    '时钟 ' +
    time +
    ' 分 · 券余额 ' +
    wallet +
    ' · 已领取 ' +
    credits +
    ' 券 · 装备订领价 ' +
    worth +
    ' 券 · 普 / 稀 / 传 ' +
    counts.join(' / ') +
    ' · 用药 ' +
    used +
    ' · 失联率 ' +
    (closed ? ((100 * dead) / closed).toFixed(1) + '%' : '—') +
    '（已结束外出 ' +
    closed +
    '）'
  if (!trips.length) el('roster').textContent = '尚未派遣居民'
  el('log').replaceChildren(
    ...events
      .sort((a, b) => b.at - a.at || b.k - a.k)
      .slice(0, 150)
      .map((v) => {
        const li = document.createElement('li')
        li.textContent = '#' + (v.id + 1) + ' · ' + v.s
        return li
      }),
  )
}
function advance(m) {
  trips.forEach((t) => t.advance(m))
  time += m
  render()
}
let speed = 0
function sync() {
  const now = Date.now()
  carry += Math.max(0, now - since) * speed
  since = Math.max(now, since)
  const m = Math.floor(carry / 60000)
  if (m) {
    carry %= 60000
    advance(m)
  }
}
el('speed').onchange = () => {
  sync()
  speed = n('speed')
  save()
}
el('setup').onsubmit = dispatch
el('advance').onclick = () => {
  if (el('skip').reportValidity()) {
    sync()
    advance(n('skip'))
  }
}
el('export').onclick = () => {
  sync()
  const data = JSON.stringify(payload(), null, 2)
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' })),
    a = document.createElement('a')
  a.href = url
  a.download = 'frontier-results.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const storageKey = 'ridgepost.research.frontier.v1'
function payload() {
  return {
    model: 1,
    wallet,
    time,
    since,
    carry,
    speed,
    trips: trips.map((t, id) => ({
      seed: seeds[id],
      departure: departures[id],
      ...t,
      cursor: t.roll.cursor(),
    })),
  }
}
function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(payload()))
  } catch {
    el('message').textContent = '浏览器无法保存实验，可导出 JSON'
  }
}
function restore() {
  try {
    const state = JSON.parse(localStorage.getItem(storageKey))
    if (!state || state.model !== 1) return
    const restored = state.trips.map((v) => {
      const t = new Frontier.Trip(v.p, v.rules, v.seed, v.id)
      for (const key of [
        'phase',
        'elapsed',
        'outward',
        'eta',
        'hp',
        'meds',
        'used',
        'credits',
        'kills',
        'rescued',
        'items',
        'log',
      ])
        t[key] = v[key]
      t.roll.restore(v.cursor)
      return t
    })
    trips.push(...restored)
    seeds.push(...state.trips.map((v) => v.seed))
    departures.push(...state.trips.map((v) => v.departure))
    sequence = trips.length
    wallet = state.wallet ?? 460
    time = state.time
    since = state.since
    carry = state.carry
    speed = state.speed
    el('speed').value = speed
  } catch {
    el('message').textContent = '研究快照无法读取'
  }
}
el('reset').onclick = () => {
  if (!confirm('清除本研究台的居民、余额和记录？')) return
  trips.length = 0
  seeds.length = 0
  departures.length = 0
  sequence = 0
  time = 0
  wallet = 460
  since = Date.now()
  carry = 0
  speed = 0
  el('speed').value = '0'
  el('message').textContent = ''
  render()
}
restore()
sync()
setInterval(sync, 250)
addEventListener('pagehide', () => {
  sync()
  save()
})
render()
