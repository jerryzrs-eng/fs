import Phaser from 'phaser'
import type {Kind, Room} from '../core/types'
import {ROOM_TYPES} from '../config/balance'
import {output,roomWidth} from '../systems/game'

export const TILE=120
export const FLOOR=116
export const PAINT:Record<Kind,number> = {
  entrance:0xbebc9d,lift:0xb3ccc3,power:0xffcd6a,diner:0xff9c76,water:0x78e0df,quarters:0xe3b0ce
}
const FAMILY='"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'
export function lettering(scene:Phaser.Scene,x:number,y:number,text:string,size:number,color:string,bold=true){
  return scene.add.text(x,y,text,{fontFamily:FAMILY,fontSize:size+'px',fontStyle:bold?'bold':'normal',color,resolution:2})
}

export class Chamber {
  readonly root:Phaser.GameObjects.Container
  readonly width:number
  readonly badge:Phaser.GameObjects.Container
  private readonly progress:Phaser.GameObjects.Rectangle
  private readonly shade:Phaser.GameObjects.Rectangle
  private readonly fire:Phaser.GameObjects.Graphics
  private readonly readyText:Phaser.GameObjects.Text
  private notice?:Phaser.GameObjects.Text
  private burning=false

  constructor(scene:Phaser.Scene,world:Phaser.GameObjects.Container,room:Room){
    const w=roomWidth(room)*TILE
    this.width=w
    this.root=scene.add.container(room.x*TILE,room.y*FLOOR)
    world.add(this.root)
    for(let i=0;i<room.size;i++){
      const frame=room.size===1?undefined:(i===0?'left':i===room.size-1?'right':'middle')
      this.root.add(scene.add.image(i*w/room.size,0,room.kind,frame).setOrigin(0).setDisplaySize(w/room.size,FLOOR))
    }
    this.shade=scene.add.rectangle(2,2,w-4,FLOOR-4,0x081b22,.62).setOrigin(0)
    this.root.add(this.shade)
    const label=ROOM_TYPES[room.kind].name
    const plaque=scene.add.graphics()
    const text=lettering(scene,18,7,label,11.5,'#fbf4dd')
    const plateWidth=Math.ceil(text.width)+20
    plaque.fillStyle(0x122323,.90).fillRoundedRect(7,5,plateWidth,20,4)
    plaque.fillStyle(PAINT[room.kind],1).fillRoundedRect(11,10,2,10,1)
    this.root.add([plaque,text])
    const production=ROOM_TYPES[room.kind].resource!==null
    const track=scene.add.rectangle(9,FLOOR-6,w-18,2.5,0x0d2021,.85).setOrigin(0,.5).setVisible(production)
    this.progress=scene.add.rectangle(9,FLOOR-6,w-18,2.5,PAINT[room.kind],1).setOrigin(0,.5).setVisible(production)
    this.root.add([track,this.progress])
    if(room.level>1 || room.size>1){
      const level=lettering(scene,plateWidth+10,8,'· '+room.size+' 联  Lv.'+room.level,10,'#fff1cd')
      level.setStroke('#122323',3)
      this.root.add(level)
    }

    this.badge=scene.add.container(w-40,17)
    const badgeInk=scene.add.graphics()
    badgeInk.fillStyle(0x172121,.85).fillRoundedRect(-28,-12,56,27,7)
      .fillTriangle(-4,13,4,13,0,19)
    badgeInk.fillStyle(PAINT[room.kind],1).fillRoundedRect(-28,-15,56,26,7)
      .fillTriangle(-4,10,4,10,0,16)
    badgeInk.lineStyle(1,0xfff6d9,.82).strokeRoundedRect(-27,-14,54,24,6)
    badgeInk.fillStyle(0x22312e,1)
    if(room.kind==='power'){
      badgeInk.fillPoints([{x:-15,y:-10},{x:-21,y:1},{x:-15,y:1},{x:-18,y:8},{x:-9,y:-4},{x:-15,y:-4}],true)
    } else if(room.kind==='water'){
      badgeInk.fillTriangle(-16,-9,-22,0,-10,0).fillEllipse(-16,0,12,9)
    } else {
      badgeInk.fillRoundedRect(-23,-2,15,7,3).fillRect(-19,5,7,2)
      badgeInk.lineStyle(1.5,0x22312e).lineBetween(-19,-8,-19,-4).lineBetween(-15,-9,-15,-5)
    }
    this.readyText=lettering(scene,-5,-3,'+'+output(room),13,'#24332d').setOrigin(0,.5)
    this.badge.add([badgeInk,this.readyText]).setVisible(false)
    this.root.add(this.badge)
    this.fire=scene.add.graphics()
    this.root.add(this.fire)
  }
  status(room:Room,powered:boolean,burning:boolean){
    this.progress.setScale(Math.min(1,Math.max(0,room.progress)),1)
    this.shade.setVisible(!powered)
    this.burning=burning
    this.fire.setVisible(burning)
    const notice=burning?'火情':!powered && room.progress<1?'待供电':''
    if(notice && !this.notice){
      this.notice=lettering(this.root.scene,this.width-8,7,notice,11,'#ffddb1')
        .setOrigin(1,0).setPadding(5,1).setBackgroundColor('#643e31')
      this.root.add(this.notice)
    }
    this.notice?.setText(notice).setVisible(!!notice)
    this.badge.setVisible(!burning && room.progress>=1 && !!ROOM_TYPES[room.kind].resource)
    if(this.badge.visible) this.readyText.setText('+'+output(room))
  }
  animate(t:number){
    if(this.badge.visible) this.badge.y=17+Math.sin(t/380)*1.6
    if(!this.burning) return
    this.fire.clear()
    for(let k=0;k<5;k++){
      const x=this.width*(k+1)/6
      const h=25+Math.sin(t/120+k*2)*7
      this.fire.fillStyle(0xff722b,.85).fillTriangle(x-9,99,x+9,99,x+3,99-h)
        .fillStyle(0xffd76c,.95).fillTriangle(x-4,99,x+5,99,x+2,104-h)
        .fillStyle(0x8d9091,.38).fillCircle(x+Math.sin(t/500+k)*9,65-(t/52+k*9)%39,5)
    }
  }
  dispose(){ this.root.destroy() }
}

export function prepareRoomFrames(scene:Phaser.Scene){
  for(const kind of ['power','diner','quarters','water']){
    const tex=scene.textures.get(kind)
    const {width:w,height:h}=tex.getSourceImage()
    const trim=Math.round(w*.042)
    tex.add('left',0,0,0,w-trim,h)
    tex.add('right',0,trim,0,w-trim,h)
    tex.add('middle',0,trim,0,w-2*trim,h)
  }
  for(let i=0;i<6;i++){
    const tex=scene.textures.get('person'+i)
    const image=tex.getSourceImage()
    const w=image.width/3
    for(let pose=0;pose<3;pose++) tex.add(String(pose),0,pose*w,0,w,image.height)
  }
}
