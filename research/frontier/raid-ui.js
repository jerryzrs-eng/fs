const el = (id) => document.getElementById(id)
for (const [id, label, value, min, max] of [
  ['pop', '人口', 18, 6, 120],
  ['growth', '成长等级', 3, 1, 10],
  ['guards', '入口守卫', 1, 0, 2],
  ['seed', '随机种子', 731, 0, 4294967295],
]) {
  const l = document.createElement('label')
  l.textContent = label
  const i = document.createElement('input')
  Object.assign(i, { type: 'number', id, value, min, max, required: true })
  l.append(i)
  el('settings').append(l)
}
const side = document.createElement('label')
side.innerHTML = '侧面梯井<input id="bridge" type="checkbox">'
el('settings').append(side)
for (const n of [0, 1, 3, 5, 6]) el('dest').add(new Option(Raids.labels[n], n))
const xy = [
  [50, 45],
  [159, 45],
  [268, 45],
  [425, 45],
  [268, 140],
  [372, 140],
  [476, 140],
  [580, 45],
  [580, 140],
]
let raid, timer
function stop() {
  clearInterval(timer)
  timer = null
  el('auto').textContent = '自动推进'
}
function reset() {
  stop()
  const v = (id) => Number(el(id).value)
  raid = new Raids.Raid(v('pop'), v('growth'), v('guards'), el('bridge').checked, v('seed'))
  draw()
}
function draw() {
  let lines = '',
    nodes = ''
  raid.edges.forEach((neighbors, id) => {
    const [x, y] = xy[id]
    for (const n of neighbors)
      if (n > id)
        lines +=
          '<line x1="' +
          x +
          '" y1="' +
          y +
          '" x2="' +
          xy[n][0] +
          '" y2="' +
          xy[n][1] +
          '" stroke="#829d88" stroke-width="4"/>'
    const hot = raid.seconds >= 30 && raid.at === id && !raid.done
    nodes +=
      '<rect x="' +
      (x - 47) +
      '" y="' +
      (y - 21) +
      '" width="94" height="44" rx="6" fill="' +
      (hot ? '#974e35' : '#304d40') +
      '"/><text x="' +
      x +
      '" y="' +
      (y + 5) +
      '" text-anchor="middle">' +
      (Raids.labels[id] ?? '侧梯') +
      '</text>'
    if (raid.reserve === id && !raid.withdrew)
      nodes += '<text x="' + x + '" y="' + (y + 43) + '" text-anchor="middle">预备员</text>'
  })
  el('map').innerHTML = lines + nodes
  el('status').textContent =
    raid.seconds +
    ' 秒 · ' +
    (raid.done || (raid.seconds < 30 ? '破门倒计时 ' + (30 - raid.seconds) : '交战中')) +
    ' · 敌方 HP ' +
    raid.enemy +
    ' · 撤离伤员 ' +
    raid.wounded +
    ' · 奖励 ' +
    raid.reward +
    ' 券' +
    (raid.drop ? '、普通服装' : '')
  el('log').replaceChildren(
    ...raid.log
      .slice()
      .reverse()
      .map((s) => {
        const li = document.createElement('li')
        li.textContent = s
        return li
      }),
  )
  if (raid.done) stop()
}
function step(n) {
  while (n--) raid.tick()
  draw()
}
el('raidform').onsubmit = (e) => {
  e.preventDefault()
  reset()
}
el('tick').onclick = () => step(1)
el('jump').onclick = () => step(10)
el('auto').onclick = () => {
  if (timer) stop()
  else if (!raid.done) {
    timer = setInterval(() => step(1), 250)
    el('auto').textContent = '暂停'
  }
}
el('send').onclick = () => {
  raid.support(Number(el('dest').value))
  draw()
}
el('withdraw').onclick = () => {
  raid.retreat()
  draw()
}
reset()
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop()
})
