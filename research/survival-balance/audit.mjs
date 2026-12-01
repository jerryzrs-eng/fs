// Research adapter; one instance per run. No production hooks in the checkout.
export const modes = ['A', 'B', 'C', 'D', 'E', 'F']
export const interfaces = [
  'manual',
  'layout',
  'all',
  'hint',
  'select',
  'train',
  'manage',
]
export const add = (map, key, n = 1) => {
  map[key] = (map[key] ?? 0) + n
}
export function award(mode, state, amount, output, pay) {
  const ratio = Math.max(0, Math.min(1, amount / output))
  if (mode === 'B') return Math.floor(pay * ratio)
  if (mode === 'C') return amount === 0 ? 0 : pay
  if (mode === 'D')
    return Math.floor(
      pay *
        (state.resources.credits < 1000
          ? 1
          : state.resources.credits < 5000
            ? 0.75
            : 0.4),
    )
  if (mode === 'F')
    return amount === 0 ? 0 : Math.floor(pay * (0.3 + 0.7 * ratio))
  return pay
}
const courseFee = 600
function copy(obj) {
  return structuredClone(obj)
}
export class Audit {
  constructor(g, { mode = 'A', ux = 'manual', care = 'none' } = {}) {
    Object.assign(this, { g, mode, ux, care })
    this.stats = {
      byAction: {},
      blocked: {},
      bands: {},
      receipts: {},
      spending: {},
      batches: {},
      warnings: 0,
      gestures: 0,
      denials: 0,
      damage: { enemy: {}, resident: {} },
      deaths: 0,
      overkill: 0,
      combatSeconds: 0,
      productionSeconds: 0,
      clinicWork: 0,
      clinicPower: 0,
      clinicLoss: 0,
      starts: 0,
      wins: 0,
      kitUse: 0,
      revived: 0,
    }
    this.recover = new Map()
    this.stats.postCombatBatchSeconds = 0
    this.stats.postCombatBatches = 0
    this.stats.offlineBlockedWork = 0
    this.stats.frozenRoomSeconds = 0
    this.live = new Map()
    this.visits = []
    this.days = {}
    this.groups = new Set()
    this.queue = new Map()
    this.stats.delays = {}
    this.stats.pendingDelays = {}
  }
  band(s) {
    return s.residents.length < 18
      ? '6–17'
      : s.residents.length < 32
        ? '18–31'
        : s.residents.length < 60
          ? '32–59'
          : '60–96'
  }
  group(a) {
    if (a.type === 'collect' && ['all', 'select', 'manage'].includes(this.ux))
      return 'production'
    if (a.type === 'claimTraining' && ['train', 'manage'].includes(this.ux))
      return 'training'
    if (this.ux === 'manage' && ['assign', 'equipItem'].includes(a.type))
      return a.type
    return ''
  }
  click(a) {
    const k = this.group(a)
    return k && this.groups.has(k) ? 0 : 1
  }
  gesture(a, n) {
    if (this.group(a)) this.groups.add(this.group(a))
    this.stats.gestures += n
    this.currentFee = n
  }
  blocked(s, a) {
    if (['build', 'upgrade', 'recruit', 'claimTraining'].includes(a.type)) {
      const key = JSON.stringify(a)
      if (!this.queue.has(key))
        this.queue.set(key, { at: s.lastTick, type: a.type })
    }
    add(this.stats.blocked, a.type)
    add(this.stats.bands, this.band(s) + '/blocked/' + a.type)
  }
  skipCurrent(s, a) {
    if (!['hint', 'select'].includes(this.ux)) return false
    const r = s.rooms.find((r) => r.id === a.roomId),
      res = r && this.g.ROOM_TYPES[r.kind].resource
    if (!res) return false
    return !this.show(s, r, s.resources[res] / this.g.capacity(s)[res])
  }
  show(s, r, fullness) {
    if (fullness >= 1 && ['hint', 'select'].includes(this.ux))
      this.stats.warnings++
    return this.ux === 'hint'
      ? fullness < 1
      : this.ux === 'select'
        ? fullness < 0.9 || s.resources.credits < 150
        : true
  }
  payout(s, r, resource, amount, output, pay, rushed) {
    if (this.recover.has(r.id)) {
      this.stats.postCombatBatchSeconds +=
        (s.lastTick - this.recover.get(r.id)) / 1000
      this.stats.postCombatBatches++
      this.recover.delete(r.id)
    }
    const res = resource ?? 'kits',
      cap = resource
        ? this.g.capacity(s)[resource]
        : this.g.medicalStorage(s).capacity
    const before = (resource ? s.resources[resource] : s.medical.kits) - amount
    const cash = resource ? award(this.mode, s, amount, output, pay) : pay
    const earned = Math.min(
      this.g.capacity(s).credits - s.resources.credits,
      cash,
    )
    const kind = amount === 0 ? 'zero' : amount < output ? 'partial' : 'whole'
    const b = this.stats.batches
    add(b, kind)
    add(b, kind + 'Pay', earned)
    add(b, 'gross', pay)
    add(b, 'intakeValue', (earned * amount) / output)
    if (before >= 0.9 * cap) add(b, 'high')
    if (amount > 0 && amount < 1) add(b, 'fractional')
    add(this.stats.receipts, rushed ? 'rush' : res, earned)
    return cash
  }
  action(s, a, result) {
    const band = this.band(s)
    add(this.stats.byAction, a.type)
    add(this.stats.bands, band + '/action/' + a.type)
    add(this.stats.bands, band + '/gestures', this.currentFee)
    if (!result.ok) return
    const key = JSON.stringify(a),
      waiting = this.queue.get(key)
    if (waiting) {
      add(this.stats.delays, a.type + '/completed')
      add(
        this.stats.delays,
        a.type + '/seconds',
        (s.lastTick - waiting.at) / 1000,
      )
      this.queue.delete(key)
    }
    if (a.type === 'heal') this.stats.kitUse++
    if (a.type === 'revive') this.stats.revived++
  }
  course(s, a) {
    const p = s.residents.find((v) => v.id === a.residentId),
      r = s.rooms.find((v) => v.id === p?.roomId)
    const stat = r && this.g.ROOM_TYPES[r.kind].trainingStat
    if (
      !p ||
      p.hp <= 0 ||
      p.adultAt !== null ||
      !stat ||
      p.stats[stat] >= 10 ||
      s.peakPopulation < 32 ||
      s.resources.credits < courseFee ||
      s.incidents.some((e) => e.roomId === r.id) ||
      !this.g.isPowered(s, r)
    )
      return { ok: false, message: '进修条件未满足' }
    s.resources.credits -= courseFee
    p.stats[stat]++
    p.trainingSeconds = 0
    return { ok: true, message: '专项进修完成' }
  }
  window(s, act, second) {
    this.groups.clear()
    add(this.stats.bands, this.band(s) + '/windows')
    if (this.care !== 'none') this.defend(s, act, second)
    if (
      ['E', 'F'].includes(this.mode) &&
      second === 30 &&
      s.peakPopulation >= 32 &&
      s.resources.credits >= 1800
    ) {
      const p = s.residents.find((p) => {
        const r = s.rooms.find((r) => r.id === p.roomId)
        const k = r && this.g.ROOM_TYPES[r.kind].trainingStat
        return (
          k &&
          p.stats[k] < 10 &&
          this.g.trainingStatus(s, p.id)?.status === 'active'
        )
      })
      if (p) act({ type: 'course', residentId: p.id }, '自愿进修')
    }
  }
  defend(s, act, second) {
    const g = this.g,
      alive = s.residents.filter(
        (p) => p.hp > 0 && p.adultAt === null && !p.pregnancy,
      )
    for (const event of s.incidents.filter((e) => e.type === 'infestation')) {
      const r = s.rooms.find((r) => r.id === event.roomId)
      const strength = (p) => g.weaponDamage(s, p.id).max + p.hp / g.maxHP(p)
      const candidates = alive
        .filter(
          (p) =>
            p.roomId !== r.id &&
            !s.incidents.some((e) => e.roomId === p.roomId),
        )
        .sort((a, b) => strength(b) - strength(a))
      for (const p of candidates.slice(
        0,
        Math.max(0, g.workerCap(r) - g.staff(s, r).length),
      ))
        act({ type: 'assign', residentId: p.id, roomId: r.id }, '支援入侵')
    }
    for (const p of s.residents) {
      if (!p.hp && s.resources.credits >= g.RULES.medical.reviveCost)
        act({ type: 'revive', residentId: p.id }, '复活')
      else if (
        p.hp > 0 &&
        p.hp < Math.floor(g.maxHP(p) * 0.8) &&
        s.medical.kits
      )
        act({ type: 'heal', residentId: p.id, expectedHp: p.hp }, '治疗重伤')
    }
    const bay = s.rooms.find((r) => r.kind === 'medbay')
    if (bay) {
      if (bay.progress >= 1 && !g.medicalCollectReason(s))
        act({ type: 'collect', roomId: bay.id }, '收药')
      if (!g.staff(s, bay).length) {
        const p = alive
          .filter((p) => !s.incidents.some((e) => e.roomId === p.roomId))
          .sort((a, b) => b.stats.I - a.stats.I)[0]
        if (p)
          act({ type: 'assign', residentId: p.id, roomId: bay.id }, '医疗值班')
      }
    } else if (
      s.peakPopulation >= 10 &&
      s.resources.credits >= 230 &&
      second === 0
    ) {
      outer: for (const r of s.rooms)
        for (const x of [r.x + g.roomWidth(r), r.x - 2])
          if (!g.buildReason(s, 'medbay', x, r.y)) {
            act({ type: 'build', kind: 'medbay', x, y: r.y }, '建设医疗室')
            break outer
          }
    }
    if (
      this.care === 'armed' &&
      second === 0 &&
      s.rooms.some((r) => r.kind === 'storageRoom') &&
      s.resources.credits > 250 &&
      s.items.filter((i) => g.ITEM_TYPES[i.kind].slot === 'weapon').length < 4
    )
      act({ type: 'orderItem', kind: 'arcCarbine' }, '守卫订领')
  }
  hit(side, dealt, rolled, kind) {
    add(this.stats.damage[side], kind + '/' + rolled)
    add(this.stats, side + 'Damage', dealt)
    this.stats.overkill += rolled - dealt
  }
  death() {
    this.stats.deaths++
  }
  step(s, offline) {
    const now = (s.lastTick - s.started) / 1000
    for (const e of s.incidents.filter((e) => e.type === 'infestation')) {
      if (!this.live.has(e)) {
        this.live.set(e, now)
        this.stats.starts++
      }
      this.stats.combatSeconds++
      const room = s.rooms.find((r) => r.id === e.roomId)
      if (this.g.ROOM_TYPES[room.kind].resource || room.kind === 'medbay')
        this.stats.productionSeconds++
    }
    for (const [e, t] of this.live)
      if (!s.incidents.includes(e)) {
        this.stats.wins++
        const r = s.rooms.find((r) => r.id === e.roomId)
        if (this.g.ROOM_TYPES[r.kind].resource || r.kind === 'medbay')
          this.recover.set(r.id, s.lastTick)
        this.visits.push(now - t)
        this.live.delete(e)
      }
    if (s.version === 5) {
      for (const r of s.rooms)
        if (r.kind === 'medbay') {
          this.stats.clinicWork += this.g.staff(s, r).length
          this.stats.clinicPower +=
            this.g.ROOM_TYPES.medbay.draw *
            r.size *
            (1 + this.g.RULES.economy.drawPerLevel * (r.level - 1))
        }
    }
  }
  away(s, seconds) {
    const tail = Math.max(0, seconds - this.g.RULES.clock.offlineDrainSeconds)
    const work = Math.max(
      0,
      Math.min(seconds, this.g.RULES.clock.maxOfflineSeconds) -
        this.g.RULES.clock.offlineDrainSeconds,
    )
    for (const i of s.incidents.filter((i) => i.type === 'infestation')) {
      this.stats.frozenRoomSeconds += tail
      const r = s.rooms.find((r) => r.id === i.roomId)
      if (this.g.ROOM_TYPES[r.kind].resource || r.kind === 'medbay')
        this.stats.offlineBlockedWork += work
    }
  }
  day(s, d) {
    this.stats.pendingDelays = {}
    for (const w of this.queue.values()) add(this.stats.pendingDelays, w.type)
    if ([1, 7, 30, 90].includes(d))
      this.days[d] = {
        ...copy(this.stats),
        alive: s.residents.filter((p) => p.hp > 0).length,
        dead: s.residents.filter((p) => !p.hp).length,
        kits: s.medical?.kits ?? 0,
        pending: this.live.size,
      }
  }
}
