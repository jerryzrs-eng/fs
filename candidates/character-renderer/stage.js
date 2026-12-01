import {Renderer,raster,preset} from './renderer.js'
import {ACTIONS,resolve,poseIndex} from './actions.js'
const VW=740,VH=336
const mix=['idle','walk','power','train-S','water','guard','melee','rifle','fire','medical','train-P','train-A','heavy','pistol','train-C','diner']
export const defaults={mode:'B',n:32,dpr:2,same:false,storm:'none',cull:true,pan:0,motion:true,seed:17}
function resident(cat,i,seed,same){
  const n=same?seed:i+seed
  const a=preset(cat,n%18)
  a.hair=n%6;a.skin=Math.floor(n/5)%6;a.coat=cat.coats[n%30].id
  a.weapon=cat.weapons[(n*7+Math.floor(n/30))%30].id;a.boots=n%3;a.trousers=Math.floor(n/3)%3
  return a
}
function quantile(sorted,p){return +(sorted[Math.min(sorted.length-1,Math.ceil(p*sorted.length)-1)]??0).toFixed(3)}
function distribution(values){const v=[...values].sort((a,b)=>a-b);return {p50:quantile(v,.5),p95:quantile(v,.95),p99:quantile(v,.99),max:v.at(-1)||0}}
export class Stage{
  static async create(parent,cat){
    const stage=new Stage();stage.cat=cat;stage.parent=parent
    await new Promise(resolve=>{
      stage.game=new Phaser.Game({type:Phaser.CANVAS,parent,width:VW,height:VH,banner:false,audio:{noAudio:true},
        render:{antialias:true,transparent:false},fps:{target:60},scene:{create(){
          const object=new Phaser.GameObjects.GameObject(this,'Residents')
          object.renderCanvas=renderer=>stage.render(renderer.currentContext)
          this.add.existing(object);resolve()
        }}})
    })
    stage.visibility=()=>{stage.last=0}
    document.addEventListener('visibilitychange',stage.visibility)
    window.addEventListener('pageshow',stage.visibility)
    return stage
  }
  async configure(opts,fresh=false){
    this.ready=false
    const o={...defaults,...opts},now=performance.now()
    if(fresh||!this.renderer||this.o?.dpr!==o.dpr||this.o?.mode!==o.mode){
      this.renderer?.dispose()
      if(this.background)this.background.width=this.background.height=1
      this.renderer=new Renderer(this.cat,o.dpr)
      await this.renderer.prepare(o.mode)
      const rooms=await Promise.all(['power','water','diner','strengthRoom'].map(k=>raster('assets/'+k+'.svg',o.dpr)))
      this.background=document.createElement('canvas')
      this.background.width=960*o.dpr;this.background.height=464*o.dpr
      const g=this.background.getContext('2d');g.scale(o.dpr,o.dpr)
      for(let floor=0;floor<4;floor++)for(let col=0;col<4;col++)g.drawImage(rooms[(col+floor)%4].c,col*240,floor*116,240,116)
      for(const {c} of rooms)c.width=c.height=1
      this.game.scale.resize(VW*o.dpr,VH*o.dpr)
    }
    this.o=o;this.clock=0;this.last=0;this.frame=0;this.generation=0
    this.actionOffset=(o.seed-17+32)%mix.length
    this.people=Array.from({length:o.n},(_,i)=>o.workload==='legacy'?preset(this.cat,i%6):resident(this.cat,i,o.seed,o.same))
    this.loadMs=performance.now()-now;this.ready=true
  }
  render(ctx){
    if(!this.ready||document.hidden)return
    const now=performance.now(),o=this.o,r=this.renderer,dt=this.last?now-this.last:0
    this.last=now;this.clock+=o.motion?Math.min(160,dt):0;this.frame++
    const switchNow=o.storm!=='none'&&this.frame%12===0
    if(switchNow){
      this.generation++
      if(o.storm==='equip')for(let i=0;i<this.people.length;i++)
        this.people[i]=resident(this.cat,i,o.seed+this.generation,o.same)
    }
    r.beginFrame()
    ctx.save();ctx.setTransform(o.dpr,0,0,o.dpr,0,0)
    ctx.fillStyle='#223632';ctx.fillRect(0,0,VW,VH)
    const scale=.72;ctx.scale(scale,scale);ctx.translate(30-o.pan,1)
    ctx.drawImage(this.background,0,0,960,464)
    let visible=0
    for(let i=0;i<o.n;i++){
      const app=this.people[i],shift=o.storm==='action'?this.generation:0
      const action=o.workload==='legacy'?['idle','walk','power','train-P'][i%4]:mix[(i+shift+this.actionOffset)%mix.length]
      const walking=action==='walk'
      const room=i%16,col=room%4,floor=Math.floor(room/4),seat=Math.floor(i/16)
      const x=col*240+22+seat*36+(walking?Math.sin(this.clock*.001+i)*15:0),y=floor*116+99-(seat%2)*3
      const sx=(x+30-o.pan)*scale
      if(o.cull&&(sx< -36||sx>VW+36))continue
      const a=resolve(this.cat,app,action),k=o.motion?poseIndex(this.clock+i*123,a.id,a.columns.length,true):0
      ctx.save();ctx.translate(x,y);r.draw(ctx,app,action,k,Boolean(i%2),o.mode);ctx.restore()
      visible++
    }
    ctx.restore()
    this.live={dt,drawMs:performance.now()-now,visible,blits:r.draws+1,bakes:r.bakes,...r.stats()}
    if(this.sample)this.sample(dt,switchNow)
  }
  async measure(options,frames=90,soakMs=0){
    if(this.sample)throw Error('测量正在运行')
    await this.configure(options,true)
    const r=this.renderer,baseline=r.stats(),interval=[],cpu=[],swaps=[],first=[]
    let draw=0,bake=0,peak=0,textures=0,seen=0,started=0
    return new Promise(resolve=>{
      this.sample=(dt,switched)=>{
        const v=this.live
        peak=Math.max(peak,v.cacheBytes);textures=Math.max(textures,v.textures)
        if(seen++<12){first.push(v.drawMs);return}
        if(!started)started=performance.now()
        interval.push(dt);cpu.push(v.drawMs);draw+=v.blits;bake+=v.bakes
        if(switched)swaps.push(v.drawMs)
        if(interval.length<frames||performance.now()-started<soakMs)return
        this.sample=null
        const end=r.stats(),result={...this.o,frames:interval.length,elapsedMs:Math.round(performance.now()-started),loadMs:+this.loadMs.toFixed(2),
          svgMs:+r.timings.reduce((n,t)=>n+t.raster,0).toFixed(2),decodeMs:+r.timings.reduce((n,t)=>n+t.load,0).toFixed(2),
          firstPaintMs:first[0],interval:distribution(interval),cpu:distribution(cpu),switchCost:distribution(swaps),visible:v.visible,
          blitsPerFrame:+(draw/interval.length).toFixed(2),bakeBlitsPerFrame:+(bake/interval.length).toFixed(2),
          sourceBytes:baseline.bytes,peakCacheBytes:peak,peakTextures:textures,evictions:end.evictions,
          sceneCanvasBytes:(this.background.width*this.background.height+this.game.canvas.width*this.game.canvas.height)*4}
        resolve(result)
      }
    })
  }
  destroy(){
    this.ready=false;this.renderer.dispose();this.background.width=this.background.height=1
    document.removeEventListener('visibilitychange',this.visibility);window.removeEventListener('pageshow',this.visibility)
    this.game.destroy(true)
  }
}
