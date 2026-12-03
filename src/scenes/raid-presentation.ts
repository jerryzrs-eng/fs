import type Phaser from 'phaser'
import type { Raid, Room } from '../core/types'
import { ENTRANCE_LEVELS, RAID } from '../config/balance'
import type { Point } from '../input/gestures'
import { roomWidth } from '../systems/layout'
import type { PresentationState } from '../ui/growth-view'
import type { RenderQuality } from '../ui/render-quality'
import { FLOOR, TILE } from './chamber'
import { floorFootY, liftCenterX, planResidentRoute, sampleResidentRoute, type RouteSegment } from './walking'

const assets = [['surface', 240, 92], ['parapet', 240, 92], ['doors', 224, 222], ['raider', 288, 330]] as const
const poses = ['idle', 'walk', 'attack', 'hit', 'fall'] as const
type Pose = typeof poses[number]
type GateState = 'normal' | 'warning' | 'attack' | 'damaged' | 'breached' | 'restoring'
type Container = Phaser.GameObjects.Container
type Image = Phaser.GameObjects.Image
type Rectangle = Phaser.GameObjects.Rectangle

export function preloadRaidPresentation(scene: Phaser.Scene, art: string, density: number) {
  // The shared immutable world atlases use the existing quality-specific output canvas.
  // Their source density is capped at 2x to limit startup rasterization on mobile.
  for (const [id, w, h] of assets) {
    scene.load.svg('vector:raid-' + id, art + 'raid-' + id + '.svg',
      { width: w * Math.min(2,density), height: h * Math.min(2,density) })
  }
}

function frames(scene: Phaser.Scene, key: string, columns: number, rows: number, name: (x: number, y: number) => string) {
  if (!scene.textures.exists(key)) return
  const t = scene.textures.get(key)
  const w = t.source[0].width / columns, h = t.source[0].height / rows
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
    const frame = name(x,y)
    if (!t.has(frame)) t.add(frame,0,x*w,y*h,w,h)
  }
}

function mix(a: Point, b: Point, fraction: number): Point {
  const t = Math.max(0,Math.min(1,fraction))
  return { x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t }
}

/** Points in existing world space for arrivals, gate contact and the surface threshold.
 * These can be reused by future visitor art without adding a model or routing node. */
export function surfaceAnchors(gate: Room, slot = 0) {
  const x=gate.x*TILE, y=gate.y*FLOOR
  return {
    arrival:{ x:x+322+slot*24, y:y-7+slot },
    approach:{ x:x+174+slot*20, y:y-20+slot*2 },
    contact:{ x:x+106+slot*16, y:y-8+slot*2 },
    threshold:{ x:x+82, y:y-11 },
  }
}

function station(room: Room, slot: number): Point {
  return { x:room.kind === 'lift' ? liftCenterX(room.x) : (room.x+roomWidth(room)*(.63+slot*.105))*TILE,
    y:floorFootY(room.y)+(room.kind==='lift' ? 0 : slot%2*2) }
}

interface RaiderView {
  unit: Container; body: Image; health: Rectangle; slot: number; hp: number
  hitAt: number; deadAt: number | null; pose: Pose
  exit: { at:number; path:RouteSegment[]; duration:number } | null
}

export class RaidPresentation {
  private readonly back: Container
  private readonly portal: Container
  private readonly front: Container
  private readonly foes: Container
  private readonly door: Image
  private readonly lamp: Rectangle
  private readonly cracks: Phaser.GameObjects.Graphics
  private readonly sparks: Phaser.GameObjects.Graphics
  private readonly trim: Image
  private readonly units = new Map<string, RaiderView>()
  private rooms: Room[] = []
  private gate?: Room
  private current?: Room
  private target?: Room
  private raid: Raid | null = null
  private guarded = false
  private previousState: PresentationState | null = null
  private previousTick = NaN
  private tickAt = 0
  private breachAt = -Infinity
  private hitAt = -Infinity
  private repairAt = -Infinity
  private state: GateState = 'normal'
  private hp = 0
  private maxHp = 0
  private frameAt = -Infinity
  private previousStill = false
  private key = ''
  private readonly ready: boolean

  constructor(private scene: Phaser.Scene, private world: Container, residents: Container) {
    this.ready = assets.every(([id]) => scene.textures.exists('raid-'+id))
    frames(scene,'raid-doors',2,3,(x,y)=>String(y+1)+(x ? '-open' : '-closed'))
    frames(scene,'raid-raider',4,5,(x,y)=>poses[y]+':'+x)
    this.back=scene.add.container()
    this.portal=scene.add.container()
    this.foes=scene.add.container()
    this.front=scene.add.container()
    const surface=scene.add.image(0,-90,'raid-surface').setOrigin(0).setDisplaySize(240,92)
    this.door=scene.add.image(21,-80,'raid-doors',this.ready ? '1-closed' : undefined).setOrigin(0).setDisplaySize(112,74)
    this.lamp=scene.add.rectangle(48,-66,6,3,0x8cb595)
    this.cracks=scene.add.graphics()
    this.sparks=scene.add.graphics()
    this.trim=scene.add.image(0,-90,'raid-parapet').setOrigin(0).setDisplaySize(240,92)
    this.portal.add([surface,this.door,this.lamp,this.cracks,this.sparks])
    this.back.add([this.portal,this.foes])
    this.front.add(this.trim)
    world.addAt(this.back,world.getIndex(residents))
    world.addAt(this.front,world.getIndex(residents)+1)
    this.back.setVisible(this.ready)
    this.front.setVisible(this.ready)
  }

  resetMotion() {
    for (const unit of this.units.values()) unit.unit.destroy()
    this.units.clear()
    this.raid=null
    this.previousState=null
    this.previousTick=NaN
    this.breachAt=this.hitAt=this.repairAt=-Infinity
    this.key=''
    this.frameAt=-Infinity
  }

  private newUnit(slot:number,hp:number): RaiderView {
    const unit=this.scene.add.container()
    const shadow=this.scene.add.image(0,1,'fx','shadow').setDisplaySize(29,6)
    const body=this.scene.add.image(0,0,'raid-raider','idle:0').setOrigin(34/72,60/66).setDisplaySize(64,59)
    const track=this.scene.add.rectangle(-11,-54,22,3,0x34413b).setOrigin(0)
    const health=this.scene.add.rectangle(-10,-53,20,1.3,0xeab577).setOrigin(0)
    unit.add([shadow,body,track,health]); this.foes.add(unit)
    return {unit,body,health,slot,hp,hitAt:-Infinity,deadAt:null,exit:null,pose:'idle'}
  }

  sync(st: PresentationState, t:number) {
    // Production publishes a new immutable State only after a real model change.
    if (!this.ready || st===this.previousState) return
    const next=st.raid ?? null
    if (st.lastTick<this.previousTick || st.lastTick-this.previousTick>2500 ||
      (next && next.id!==this.raid?.id)) this.resetMotion()
    this.previousState=st
    const prev=this.raid
    const oldRoom=this.current
    this.rooms=st.rooms
    this.gate=this.rooms.find(room=>room.kind==='entrance')
    if (!this.gate) {
      this.resetMotion(); this.back.setVisible(false); this.front.setVisible(false); return
    }
    this.back.setVisible(true)
    this.current=this.rooms.find(room=>room.id===next?.roomId)
    this.target=next?.targetId ? this.rooms.find(room=>room.id===next.targetId) : undefined
    this.guarded=next?.phase==='combat' && st.residents.some(p=>p.roomId===next.roomId && p.hp>0 && p.adultAt==null && !p.pregnancy && !p.awaitingAssignment)
    if (this.previousTick!==st.lastTick) { this.tickAt=t; this.previousTick=st.lastTick; this.frameAt=-Infinity }
    if (prev?.phase==='breaching' && next?.phase==='combat') this.breachAt=t
    if (prev && next && next.gateHp<prev.gateHp) this.hitAt=t
    const ended=!!prev && prev.phase!=='resolved' && next?.phase==='resolved'
    if (ended) this.repairAt=t
    this.raid=next
    this.maxHp=(next && next.phase!=='resolved') ? next.gateMaxHp : ENTRANCE_LEVELS[this.gate.level-1].hp
    this.hp=(next && next.phase!=='resolved') ? next.gateHp : this.maxHp
    for (const enemy of next?.phase!=='resolved' ? next?.enemies??[] : []) {
      let view=this.units.get(enemy.id)
      if (!view) {
        const occupied=new Set([...this.units.values()].map(u=>u.slot))
        let slot=0
        while (occupied.has(slot)) slot++
        view=this.newUnit(slot,enemy.hp); this.units.set(enemy.id,view)
      }
      if (view.hp>enemy.hp) view.hitAt=t
      view.hp=enemy.hp
      view.health.setScale(enemy.hp/RAID.enemy.maxHP,1)
    }
    for (const [id,view] of this.units) {
      if (view.deadAt!==null || view.exit || (next?.phase!=='resolved' && next?.enemies.some(e=>e.id===id))) continue
      if (ended && next?.outcome==='escaped' && oldRoom) {
        const path=planResidentRoute(this.rooms,oldRoom,this.gate,
          {x:view.unit.x,y:view.unit.y},station(this.gate,view.slot))
        view.exit={at:t,path,duration:path.reduce((sum,leg)=>sum+leg.durationMs,0)}
      } else if (prev && (next || st.raidRewards.some(reward=>reward.raidId===prev.id))) {
        // A dropped intermediate snapshot can hide the outcome. Only play a fall
        // for a witnessed casualty or a confirmed victory receipt.
        view.deadAt=t; view.health.setScale(0,1)
      } else {
        view.unit.destroy(); this.units.delete(id)
      }
    }
    this.portal.setPosition(this.gate.x*TILE,this.gate.y*FLOOR)
    this.trim.setPosition(this.gate.x*TILE,this.gate.y*FLOOR-90)
    this.updateGate(t)
  }

  private updateGate(t:number) {
    if (!this.gate) return
    const phase=this.raid?.phase
    this.state=phase==='warning'?'warning':phase==='breaching'?
      (this.hp<this.maxHp*.65?'damaged':'attack'):phase==='combat'||phase==='moving'?'breached':
        t-this.repairAt<1150?'restoring':'normal'
    const severity=this.hp===0 ? 0 : this.hp<this.maxHp*.34 ? 2 : this.hp<this.maxHp*.75 ? 1 : 0
    const key=this.gate.level+'/'+this.state+'/'+severity
    if (key===this.key) return
    this.key=key
    this.door.setFrame(this.gate.level+(this.state==='breached'?'-open':'-closed'))
    this.lamp.setFillStyle(this.state==='normal' ? 0x9ad9aa : this.state==='restoring'?0x9ce7d3:
      this.state==='warning'?0xffcb71:0xff694e).setAlpha(1)
    this.cracks.clear()
    if (severity>0) {
      this.cracks.lineStyle(1.6,0x3b4137).beginPath().moveTo(92,-42)
        .lineTo(85,-38).lineTo(89,-34).lineTo(81,-28).strokePath()
      if (severity===2) this.cracks.beginPath().moveTo(65,-34).lineTo(72,-30).lineTo(68,-26).lineTo(77,-20).strokePath()
    }
  }

  private onScreen(x:number,y:number,w:number,h:number) {
    const sx=this.world.x+x*this.world.scaleX, sy=this.world.y+y*this.world.scaleY
    const parent=this.world.parentContainer
    return sx+w*this.world.scaleX>=0 && sy+h*this.world.scaleY>=0 &&
      sx<=this.scene.scale.width/(parent?.scaleX??1) && sy<=this.scene.scale.height/(parent?.scaleY??1)
  }

  paint(t:number, still:boolean, quality:RenderQuality) {
    if (!this.ready || !this.gate) return
    const visible=this.onScreen(this.portal.x,this.portal.y-90,240,92)
    this.portal.setVisible(visible); this.front.setVisible(visible)
    if (this.previousStill!==still) { this.frameAt=-Infinity; this.previousStill=still }
    if (still) this.repairAt=-Infinity
    if (!this.raid && !this.units.size && this.state==='normal') return
    const interval=quality==='economy'?100:quality==='balanced'?50:32
    if (t-this.frameAt<interval) return
    this.frameAt=t
    this.updateGate(t)
    if (visible) {
      this.sparks.clear()
      if (this.state!=='normal') this.lamp.setAlpha(still?1:.7+.3*Math.cos(t*.008))
      if (this.raid?.phase==='breaching' && !still && t-this.hitAt<200) {
        const dx=(t-this.hitAt)/16
        this.sparks.lineStyle(1.6,0xffcf83,1-dx/15)
        for (let i=0;i<(quality==='economy'?2:4);i++) this.sparks.lineBetween(96+dx,-34+i,100+dx*1.5,-41+i*4)
      }
    }
    for (const [id,v] of this.units) {
      if (!this.paintUnit(v,t,still)) {v.unit.destroy(); this.units.delete(id)}
    }
  }

  private paintUnit(v:RaiderView,t:number,still:boolean) {
    const gate=this.gate!, anchor=surfaceAnchors(gate,v.slot)
    const r=this.raid
    let at:Point={x:v.unit.x,y:v.unit.y}, pose:Pose='idle', alpha=1, facingRight=false
    if (v.exit) {
      const age=t-v.exit.at, travel=Math.min(3200,v.exit.duration)
      if (still || age>=travel+1400) return false
      if (age<travel) {
        const pos=sampleResidentRoute(v.exit.path,age/travel*v.exit.duration)
        if (pos) { at=pos; facingRight=pos.dx>0 }
      } else {
        // The stairs inside the surface tunnel are occluded by its roof.
        const u=(age-travel)/1400
        at=u<.25?mix(station(gate,v.slot),{x:anchor.threshold.x,y:floorFootY(gate.y)},u*4):
          mix(anchor.threshold,anchor.arrival,(u-.25)/.75)
        alpha=u<.25?1-u*4:Math.min(1,(u-.25)*8,(1-u)*5)
        facingRight=u>=.25
      }
      pose='walk'
    } else if (v.deadAt!==null) {
      const age=t-v.deadAt
      if (still || age>650) return false
      pose='fall'; alpha=1-age/650
    } else if (r) {
      const fraction=still?0:Math.max(0,Math.min(.99,(t-this.tickAt)/1000))
      if (r.phase==='warning') {
        const travel=(RAID.warningSeconds-r.remaining+fraction)/RAID.warningSeconds
        at=travel<.65?mix(anchor.arrival,anchor.approach,travel/.65):mix(anchor.approach,anchor.contact,(travel-.65)/.35)
        pose='walk'
      } else if (r.phase==='breaching') {
        at=anchor.contact; pose='attack'
      } else if (this.current) {
        at=station(this.current,v.slot)
        if (r.phase==='moving' && this.target) {
          const progress=(RAID.moveSeconds-r.remaining+fraction)/RAID.moveSeconds
          const dest=station(this.target,v.slot)
          at=mix(at,dest,progress); facingRight=dest.x>station(this.current,v.slot).x; pose='walk'
        } else if (!still && t-this.breachAt<900 && r.roomId===gate.id) {
          const u=(t-this.breachAt)/900
          at=u<.4?mix(anchor.contact,anchor.threshold,u/.4):mix({x:anchor.threshold.x,y:floorFootY(gate.y)},at,(u-.4)/.6)
          alpha=u<.4?1-u/.4:Math.min(1,(u-.4)*4)
          pose='walk'; facingRight=u>=.4
        } else if (r.phase==='combat' && this.guarded) pose='attack'
        if (t-v.hitAt<260) pose='hit'
      }
    } else return false
    const shown=this.onScreen(at.x-35,at.y-62,72,68)
    v.unit.setPosition(at.x,at.y).setVisible(shown)
    v.pose=pose
    if (shown) {
      const index=pose==='fall'?Math.min(3,Math.floor((t-v.deadAt!)/105)):still?0:Math.floor((t+v.slot*110)/(pose==='attack'?145:170))%4
      v.body.setFlipX(facingRight).setFrame(pose+':'+index)
      v.unit.setAlpha(alpha)
    }
    return true
  }

  snapshot() {
    return {phase:this.raid?.phase??'idle',state:this.state,level:this.gate?.level??0,hp:this.hp,maxHp:this.maxHp,
      roomId:this.raid?.roomId??null,targetId:this.raid?.targetId??null,
      enemies:[...this.units].map(([id,v])=>({id,hp:v.hp,x:v.unit.x,y:v.unit.y,pose:v.pose,visible:v.unit.visible}))}
  }

  destroy() { this.units.clear(); this.back.destroy(); this.front.destroy() }
}
