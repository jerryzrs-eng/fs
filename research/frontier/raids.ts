// 临时原型契约。未来以 v0.3.2 正式战斗接口为准。
namespace Raids {
  export const labels = ['入口', '工坊', '上层电梯', '净水间', '下层电梯', '医务室', '宿舍']
  export function graph(bridge: boolean) {
    const edges = [[1], [0, 2], [1, 3, 4], [2], [2, 5], [4, 6], [5]]
    // 可选第二组对齐梯井，用两条通道连接净水间与宿舍
    if (bridge) {
      edges[3].push(7)
      edges[6].push(8)
      edges.push([3, 8], [7, 6])
    }
    return edges
  }
  export function path(edges: number[][], start: number, goal: number) {
    const queue = [[start]],
      seen = new Set([start])
    for (const trail of queue) {
      const at = trail[trail.length - 1]
      if (at === goal) return trail
      for (const n of edges[at])
        if (!seen.has(n)) {
          seen.add(n)
          queue.push([...trail, n])
        }
    }
    return []
  }
  export class Raid {
    edges: number[][]
    enemy: number
    at = 0
    seconds = 0
    stay = 0
    done = ''
    visited = new Set<number>()
    guard: number[]
    reserve = 6
    route: number[] = []
    withdrew = false
    log: string[] = []
    roll: () => number
    moveClock = 0
    aidClock = 0
    travel: number[] = []
    fights = 0
    wounded = 0
    reward = 0
    drop = false
    constructor(
      pop: number,
      growth: number,
      guards: number,
      bridge: boolean,
      seed: number,
      readonly verbose = true,
      readonly firstTrial = false,
    ) {
      this.edges = graph(bridge)
      this.guard = [guards, 1, 0, 1, 0, 0, 1, 0, 0]
      this.roll = Frontier.stream(seed, 310)
      this.enemy = Math.round(
        Math.min(
          firstTrial ? Infinity : 61,
          22 + Math.min(60, pop) * 0.65 + Math.min(10, growth) * 2,
        ) *
          (0.85 + 0.3 * this.roll()),
      )
      this.note('发现外敌，距破门 30 秒')
    }
    note(s: string) {
      if (this.verbose) this.log.push(this.seconds + ' 秒 · ' + s)
    }
    support(to: number) {
      if (this.done || this.withdrew || this.guard[to] === undefined || [2, 4, 7, 8].includes(to))
        return
      this.aidClock = 0
      this.route = path(this.edges, this.reserve, to).slice(1)
      this.note('预备员前往' + labels[to])
    }
    tick() {
      if (this.done) return
      this.seconds++
      if (this.route.length && (this.firstTrial ? this.seconds : ++this.aidClock) % 3 === 0) {
        this.reserve = this.route.shift()!
        this.note('增援经过' + (labels[this.reserve] ?? '侧梯'))
      }
      if (this.seconds < 30) return
      if (this.travel.length) {
        if ((this.firstTrial ? this.seconds : ++this.moveClock) % 3 === 0) {
          this.at = this.travel.shift()!
          this.note('外敌进入' + (labels[this.at] ?? '侧梯'))
        }
        return
      }
      if (!this.visited.has(this.at)) {
        this.stay++
        const force = this.guard[this.at] + Number(this.reserve === this.at && !this.withdrew)
        if (force) {
          const dmg = force * (1 + Math.floor(this.roll() * 3))
          this.enemy = Math.max(0, this.enemy - dmg)
          this.note('房内 ' + force + ' 人抵抗，敌剩 ' + this.enemy)
          if (!this.enemy) {
            this.done = '击退'
            this.reward = 2
            this.drop = this.roll() < 0.04
            this.note(this.drop ? '缴获普通服装与 2 券' : '缴获 2 券')
            return
          }
          if (this.stay === 5 && this.guard[this.at]) {
            this.guard[this.at]--
            this.wounded++
            this.note('一名守卫负伤撤离')
          }
        }
        if (this.stay < (force ? 7 : 2)) return
        this.visited.add(this.at)
        this.fights += Number(this.stay >= 5)
        this.stay = 0
      }
      const options = [0, 1, 3, 5, 6]
        .filter((n) => !this.visited.has(n))
        .map((n) => path(this.edges, this.at, n))
        .filter((p) => p.length)
      options.sort((a, b) => a.length - b.length || a[a.length - 1] - b[b.length - 1])
      if (!options.length) {
        this.done = '撤走'
        this.note('外敌撤走，结束警报')
        return
      }
      this.travel = options[0].slice(1)
    }
    retreat() {
      if (!this.withdrew && !this.done) {
        this.withdrew = true
        this.route = []
        this.note('预备员撤至安全区')
      }
    }
  }
}

namespace Raids {
  // 仅在前台通过资格检查后累计的秒数。每次入侵结束后重抽一次。
  export function cooldown(seed: number, lost: boolean) {
    return (lost ? 90 : 45) * 60 + Math.floor(Frontier.stream(seed, 902)() * 901)
  }
  export function eligible(
    pop: number,
    fitAdults: number,
    supplied: boolean,
    online: boolean,
    active: boolean,
  ) {
    return online && !active && supplied && pop >= 12 && fitAdults >= 4
  }
}
