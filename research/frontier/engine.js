"use strict";
// 临时原型契约。未来以 v0.3.2 正式战斗接口为准。
var Frontier;
(function (Frontier) {
    Frontier.names = ['普通', '稀有', '传奇'];
    Frontier.stats = 'SPECIAL';
    Frontier.weapons = [
        [0, 1],
        [2, 4],
        [4, 7],
        [7, 11],
    ];
    const outfits = [
        [0, 0, 0, 0, 0, 0, 0],
        [2, 0, 0, 0, 0, 0, 0],
        [0, 2, 0, 0, 0, 1, 0],
        [0, 0, 3, 2, 1, 0, 1],
    ];
    Frontier.defaults = { danger: 0.47, find: 0.02, bag: 4, healAt: 45 };
    Frontier.recruit = () => ({
        attributes: [2, 2, 2, 2, 2, 2, 2],
        weapon: 1,
        outfit: 0,
        maxHP: 100,
        hp: 100,
        meds: 2,
        limit: 120,
    });
    function stream(seed, id) {
        let x = (seed ^ Math.imul(id + 1, 0x9e3779b1)) >>> 0;
        const next = () => {
            x = (x + 0x6d2b79f5) >>> 0;
            let y = Math.imul(x ^ (x >>> 15), 1 | x);
            y ^= y + Math.imul(y ^ (y >>> 7), 61 | y);
            return ((y ^ (y >>> 14)) >>> 0) / 4294967296;
        };
        return Object.assign(next, {
            cursor: () => x,
            restore: (v) => {
                x = v >>> 0;
            },
        });
    }
    Frontier.stream = stream;
    Frontier.value = (i) => (i.weapon ? [35, 85, 180] : [25, 70, 160])[i.tier];
    class Trip {
        constructor(p, rules, seed, id, verbose = true) {
            this.p = p;
            this.rules = rules;
            this.id = id;
            this.verbose = verbose;
            this.phase = 'out';
            this.elapsed = 0;
            this.outward = 0;
            this.eta = 0;
            this.used = 0;
            this.credits = 0;
            this.kills = 0;
            this.rescued = false;
            this.items = [];
            this.log = [];
            this.roll = stream(seed, id);
            this.hp = p.hp;
            this.meds = p.meds;
            this.effective = p.attributes.map((a, i) => Math.min(12, a + outfits[p.outfit][i]));
            this.note('离开前哨');
        }
        note(s) {
            if (this.verbose)
                this.log.push(this.elapsed + ' 分 · ' + s);
        }
        recall() {
            if (this.phase !== 'out')
                return;
            this.eta = Math.ceil(this.outward / 2);
            this.phase = this.eta ? 'back' : 'gate';
            this.note('召回，剩余 ' + this.eta + ' 分');
        }
        rescue() {
            if (this.phase !== 'dead')
                return;
            this.items = [];
            this.credits = 0;
            this.hp = 1;
            this.eta = 60;
            this.rescued = true;
            this.phase = 'back';
            this.note('救援队接回，放弃战利品');
        }
        claim() {
            if (this.phase !== 'gate')
                return false;
            this.phase = 'claimed';
            this.note('物资交接完成');
            return true;
        }
        advance(minutes) {
            for (let m = 0; m < minutes; m++) {
                if (this.phase === 'back') {
                    this.elapsed++;
                    if (--this.eta === 0) {
                        this.phase = 'gate';
                        this.note('到达入口，等待领取');
                    }
                }
                else if (this.phase === 'out') {
                    this.elapsed++;
                    this.outward++;
                    if (this.outward % 15 === 0)
                        this.event();
                    if (this.phase === 'out' &&
                        (this.outward >= this.p.limit || this.items.length >= this.capacity))
                        this.recall();
                }
                else
                    break;
            }
        }
        get capacity() {
            return this.rules.bag + Math.floor(this.effective[0] / 4);
        }
        event() {
            const [s, p, e, c, i, a, l] = this.effective;
            const depth = this.outward / 60;
            if (this.roll() < Math.min(0.86, this.rules.danger + 0.035 * depth)) {
                const [lo, hi] = Frontier.weapons[this.p.weapon];
                const power = lo + Math.floor(this.roll() * (hi - lo + 1)) + 0.32 * s + 0.28 * a;
                const foe = 4 + 2 * depth + 8 * this.roll();
                const hit = Math.max(1, Math.round(6 + depth * 2 + Math.max(0, foe - power) * 1.25 - e * 0.65));
                this.hp = Math.max(0, this.hp - hit);
                this.note('遭遇巡游兽，损失 ' + hit + ' HP');
                if (!this.hp) {
                    this.phase = 'dead';
                    this.note('失联，可呼叫救援');
                    return;
                }
                if (this.hp <= (this.p.maxHP * this.rules.healAt) / 100 && this.meds) {
                    const heal = Math.min(this.p.maxHP - this.hp, Math.round(this.p.maxHP * (0.4 + 0.015 * i)));
                    this.hp += heal;
                    this.meds--;
                    this.used++;
                    this.note('自动用药，恢复 ' + heal + ' HP');
                }
                if (power < foe) {
                    this.note('脱离接触');
                    return;
                }
                this.kills++;
                this.note('击退巡游兽');
            }
            else if (this.roll() < c * 0.025) {
                this.credits = Math.min(8, this.credits + 2);
                this.note('与驿站交换，获得补贴（每趟上限 8 券）');
                return;
            }
            else
                this.note('搜索废弃工棚');
            this.credits = Math.min(8, this.credits + 1);
            if (this.roll() < this.rules.find * (1 + p * 0.045)) {
                const q = this.roll(), legendary = depth >= 3 ? 0.003 + l * 0.0006 : 0;
                const rare = 0.045 + Math.min(depth, 6) * 0.015 + l * 0.004;
                const tier = q < legendary ? 2 : q < legendary + rare ? 1 : 0;
                const weapon = this.roll() < 0.5;
                this.items.push({ tier, weapon });
                this.note('找到' + Frontier.names[tier] + (weapon ? '武器' : '服装'));
            }
        }
    }
    Frontier.Trip = Trip;
})(Frontier || (Frontier = {}));
(function (Frontier) {
    Frontier.rationCost = 4;
    function dispatchBlock(now, departures, phases, wallet = Infinity) {
        if (wallet < Frontier.rationCost)
            return '整备需要 4 张建设券';
        if (phases.filter((s) => s !== 'claimed').length >= 3)
            return '外勤名额已满，请先回收队员';
        if (departures.filter((t) => t > now - 1440).length >= 4)
            return '滚动 24 小时的 4 次派遣已用完';
        return '';
    }
    Frontier.dispatchBlock = dispatchBlock;
})(Frontier || (Frontier = {}));
// 临时原型契约。未来以 v0.3.2 正式战斗接口为准。
var Raids;
(function (Raids) {
    Raids.labels = ['入口', '工坊', '上层电梯', '净水间', '下层电梯', '医务室', '宿舍'];
    function graph(bridge) {
        const edges = [[1], [0, 2], [1, 3, 4], [2], [2, 5], [4, 6], [5]];
        // 可选第二组对齐梯井，用两条通道连接净水间与宿舍
        if (bridge) {
            edges[3].push(7);
            edges[6].push(8);
            edges.push([3, 8], [7, 6]);
        }
        return edges;
    }
    Raids.graph = graph;
    function path(edges, start, goal) {
        const queue = [[start]], seen = new Set([start]);
        for (const trail of queue) {
            const at = trail[trail.length - 1];
            if (at === goal)
                return trail;
            for (const n of edges[at])
                if (!seen.has(n)) {
                    seen.add(n);
                    queue.push([...trail, n]);
                }
        }
        return [];
    }
    Raids.path = path;
    class Raid {
        constructor(pop, growth, guards, bridge, seed, verbose = true, firstTrial = false) {
            this.verbose = verbose;
            this.firstTrial = firstTrial;
            this.at = 0;
            this.seconds = 0;
            this.stay = 0;
            this.done = '';
            this.visited = new Set();
            this.reserve = 6;
            this.route = [];
            this.withdrew = false;
            this.log = [];
            this.moveClock = 0;
            this.aidClock = 0;
            this.travel = [];
            this.fights = 0;
            this.wounded = 0;
            this.reward = 0;
            this.drop = false;
            this.edges = graph(bridge);
            this.guard = [guards, 1, 0, 1, 0, 0, 1, 0, 0];
            this.roll = Frontier.stream(seed, 310);
            this.enemy = Math.round(Math.min(firstTrial ? Infinity : 61, 22 + Math.min(60, pop) * 0.65 + Math.min(10, growth) * 2) *
                (0.85 + 0.3 * this.roll()));
            this.note('发现外敌，距破门 30 秒');
        }
        note(s) {
            if (this.verbose)
                this.log.push(this.seconds + ' 秒 · ' + s);
        }
        support(to) {
            if (this.done || this.withdrew || this.guard[to] === undefined || [2, 4, 7, 8].includes(to))
                return;
            this.aidClock = 0;
            this.route = path(this.edges, this.reserve, to).slice(1);
            this.note('预备员前往' + Raids.labels[to]);
        }
        tick() {
            if (this.done)
                return;
            this.seconds++;
            if (this.route.length && (this.firstTrial ? this.seconds : ++this.aidClock) % 3 === 0) {
                this.reserve = this.route.shift();
                this.note('增援经过' + (Raids.labels[this.reserve] ?? '侧梯'));
            }
            if (this.seconds < 30)
                return;
            if (this.travel.length) {
                if ((this.firstTrial ? this.seconds : ++this.moveClock) % 3 === 0) {
                    this.at = this.travel.shift();
                    this.note('外敌进入' + (Raids.labels[this.at] ?? '侧梯'));
                }
                return;
            }
            if (!this.visited.has(this.at)) {
                this.stay++;
                const force = this.guard[this.at] + Number(this.reserve === this.at && !this.withdrew);
                if (force) {
                    const dmg = force * (1 + Math.floor(this.roll() * 3));
                    this.enemy = Math.max(0, this.enemy - dmg);
                    this.note('房内 ' + force + ' 人抵抗，敌剩 ' + this.enemy);
                    if (!this.enemy) {
                        this.done = '击退';
                        this.reward = 2;
                        this.drop = this.roll() < 0.04;
                        this.note(this.drop ? '缴获普通服装与 2 券' : '缴获 2 券');
                        return;
                    }
                    if (this.stay === 5 && this.guard[this.at]) {
                        this.guard[this.at]--;
                        this.wounded++;
                        this.note('一名守卫负伤撤离');
                    }
                }
                if (this.stay < (force ? 7 : 2))
                    return;
                this.visited.add(this.at);
                this.fights += Number(this.stay >= 5);
                this.stay = 0;
            }
            const options = [0, 1, 3, 5, 6]
                .filter((n) => !this.visited.has(n))
                .map((n) => path(this.edges, this.at, n))
                .filter((p) => p.length);
            options.sort((a, b) => a.length - b.length || a[a.length - 1] - b[b.length - 1]);
            if (!options.length) {
                this.done = '撤走';
                this.note('外敌撤走，结束警报');
                return;
            }
            this.travel = options[0].slice(1);
        }
        retreat() {
            if (!this.withdrew && !this.done) {
                this.withdrew = true;
                this.route = [];
                this.note('预备员撤至安全区');
            }
        }
    }
    Raids.Raid = Raid;
})(Raids || (Raids = {}));
(function (Raids) {
    // 仅在前台通过资格检查后累计的秒数。每次入侵结束后重抽一次。
    function cooldown(seed, lost) {
        return (lost ? 90 : 45) * 60 + Math.floor(Frontier.stream(seed, 902)() * 901);
    }
    Raids.cooldown = cooldown;
    function eligible(pop, fitAdults, supplied, online, active) {
        return online && !active && supplied && pop >= 12 && fitAdults >= 4;
    }
    Raids.eligible = eligible;
})(Raids || (Raids = {}));
