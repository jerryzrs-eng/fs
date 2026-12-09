// The scene samples committed model snapshots. Elapsed visual time selects poses only.
import Phaser from 'phaser'
import type { EnvironmentArt } from '../presentation/environment-art'
import { ENEMY_TYPES, RULES } from '../config/balance'
import type { Enemy, InfestationIncident } from '../core/types'

const poses = ['idle', 'attack', 'hit', 'fall'] as const
export const guardPoses = ['strike', 'aim', 'hit', 'down'] as const

export function prepareBattleFrames(scene: Phaser.Scene) {
  function slice(key: string, rows: readonly string[]) {
    const texture = scene.textures.get(key)
    const w = texture.source[0].width / 4, h = texture.source[0].height / rows.length
    rows.forEach((row, i) => {
      for (let j = 0; j < 4; j++) texture.add(row + ':' + j, 0, j * w, i * h, w, h)
    })
  }
  for (const kind of Object.keys(ENEMY_TYPES)) slice(kind + '-anim', poses)
  for (let i = 0; i < 6; i++) {
    const key = 'person' + i + '-combat'
    slice(key, guardPoses)
    for (const pose of guardPoses) {
      scene.anims.create({ key: 'person' + i + ':' + pose,
        frames: [0, 1, 2, 3].map(n => ({ key, frame: pose + ':' + n })), frameRate: 7,
        repeat: pose === 'down' ? 0 : -1 })
    }
  }
}

interface Foe {
  kind: Enemy['kind']
  hp: number
  unit: Phaser.GameObjects.Container
  sprite: Phaser.GameObjects.Image
  bar: Phaser.GameObjects.Rectangle
  lastHit: number
  fall: number | null
  slot: number
}

export class BattleView {
  private foes = new Map<string, Foe>()
  private roundAt = -Infinity
  private elapsed = -1
  private guards = false

  constructor(private parent: Phaser.GameObjects.Container, private width: number, private art?: EnvironmentArt) {}

  sync(incident: InfestationIncident | undefined, guards: boolean, t: number, still: boolean) {
    this.guards = guards
    if (incident && this.elapsed >= 0 && incident.elapsedSeconds !== this.elapsed &&
        incident.elapsedSeconds % RULES.combat.roundSeconds === 0) this.roundAt = t
    this.elapsed = incident?.elapsedSeconds ?? -1
    if (!incident) this.roundAt = -Infinity
    const live = new Set<string>()
    for (const enemy of incident?.enemies ?? []) {
      live.add(enemy.id)
      let foe = this.foes.get(enemy.id)
      if (!foe || foe.kind !== enemy.kind) {
        foe?.unit.destroy()
        const scene = this.parent.scene
        const used = new Set([...this.foes.values()].filter(f => f.fall === null).map(f => f.slot))
        let slot = 0
        while (used.has(slot)) slot++
        const unit = scene.add.container(this.width * (.61 + (slot % 4) * .095), 102 + slot % 2 * 4)
        const sprite = scene.add.image(0, 0, enemy.kind + '-anim', 'idle:0').setOrigin(.5,1).setDisplaySize(55,38)
        if (enemy.kind === 'glowMoth') sprite.setY(-14)
        const shadow = scene.add.image(0, 1, 'fx','shadow').setDisplaySize(32,6)
        const h = enemy.kind === 'glowMoth' ? -49 : -36
        const track = scene.add.rectangle(-13,h,26,4,0x28332c).setOrigin(0,.5)
        const bar = scene.add.rectangle(-12,h,24,2,0xf1b676).setOrigin(0,.5)
        unit.add([shadow,sprite,track,bar])
        this.parent.add(unit)
        foe = { kind: enemy.kind, hp: enemy.hp, unit, sprite, bar, slot, lastHit: -Infinity, fall: null }
        this.foes.set(enemy.id,foe)
      }
      if (foe.hp > enemy.hp) foe.lastHit = t
      foe.fall = null
      foe.hp = enemy.hp
      foe.bar.setScale(enemy.hp / ENEMY_TYPES[enemy.kind].maxHP,1)
    }
    for (const [id,foe] of this.foes) {
      this.bindTexture(foe)
      if (!live.has(id) && foe.fall === null) {
        foe.hp = 0
        foe.bar.setScale(0,1)
        foe.fall = t
      }
      if (foe.fall !== null && (still || t - foe.fall > 470)) {
        foe.unit.destroy()
        this.foes.delete(id)
      }
    }
  }

  private bindTexture(foe: Foe) {
    const base = foe.kind + '-anim'
    const key = this.art?.texture(base) ?? base
    if (foe.sprite.texture.key !== key) {
      foe.sprite.setTexture(key, foe.sprite.frame.name).setDisplaySize(55, 38)
    }
  }

  refreshArt() {
    for (const foe of this.foes.values()) this.bindTexture(foe)
  }

  paint(t: number, still: boolean) {
    for (const foe of this.foes.values()) {
      const age = t - this.roundAt
      let pose: (typeof poses)[number] = 'idle'
      let since = t + foe.slot * 170
      if (foe.fall !== null) { pose = 'fall'; since = t - foe.fall }
      else if (!still && t - foe.lastHit < 300) { pose = 'hit'; since = t - foe.lastHit }
      else if (this.guards && (still || (age >= 300 && age < 800))) { pose = 'attack'; since = age - 300 }
      const frame = still ? 0 : Math.floor(Math.max(0,since) / (pose === 'idle' ? 185 : 110)) % 4
      const hover = foe.kind === 'glowMoth' ? -14 + (still ? 0 : Math.sin(t *.005 + foe.slot) * 2.6) : 0
      foe.sprite.setY(hover).setFrame(pose + ':' + frame)
      foe.unit.setAlpha(pose === 'fall' ? Math.max(0,1 - since/470) : 1)
    }
  }

  get snapshot() {
    return { enemies: [...this.foes].map(([id,f]) => ({id,kind:f.kind,hp:f.hp,
      pose:String(f.sprite.frame.name).split(':')[0],frame:String(f.sprite.frame.name)})) }
  }
}
