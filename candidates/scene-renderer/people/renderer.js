import {ACTIONS,resolve,originalRows} from './actions.js'
export const W=80,H=72,FOOT=[40,66]
const rad=a=>a*Math.PI/180
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
const applies=(value,list)=>list.includes(value)
export function preset(cat,index){
  const p=cat.looks[index]
  return {version:1,look:p.id,life:'adult',face:p.base,hair:p.base,skin:p.base,coat:p.coat,
    trousers:0,boots:0,armor:'none',weapon:'none'}
}
export function parseAppearance(cat,obj){
  if(!obj||obj.version!==1||!cat.looks.some(v=>v.id===obj.look))throw Error('未知版本或居民编号')
  if(!applies(obj.life,['adult','child','pregnant'])||!applies(obj.armor,['none','bib','strap']))throw Error('人物状态或防护层无效')
  for(const [key,max] of [['skin',5],['hair',5],['face',5],['boots',2],['trousers',2]])
    if(!Number.isInteger(obj[key])||obj[key]<0||obj[key]>max)throw Error('部件编号无效 · '+key)
  for(const [key,list] of [['coat',cat.coats],['weapon',cat.weapons]])
    if(obj[key]!=='none'&&!list.some(v=>v.id===obj[key]))throw Error('未知装备 · '+key)
  return Object.fromEntries(Object.keys(preset(cat,0)).map(k=>[k,obj[k]]))
}
class SurfaceCache{
  constructor(bytes,count){this.cap=bytes;this.limit=count;this.map=new Map();this.bytes=0;this.hits=0;this.misses=0;this.evictions=0}
  get(key,w,h,paint){
    let c=this.map.get(key)
    if(c){this.map.delete(key);this.map.set(key,c);this.hits++;return c}
    this.misses++
    const size=w*h*4
    while(this.map.size&&(this.bytes+size>this.cap||this.map.size>=this.limit)){
      const first=this.map.keys().next().value,old=this.map.get(first)
      this.bytes-=old.width*old.height*4;this.map.delete(first);old.width=old.height=1;this.evictions++
    }
    c=canvas(w,h);paint(c.getContext('2d'));this.map.set(key,c);this.bytes+=size;return c
  }
  clear(){for(const c of this.map.values())c.width=c.height=1;this.map.clear();this.bytes=0}
}
export async function raster(url,dpr){
  const start=performance.now(),img=new Image()
  img.src=url
  await img.decode()
  const loaded=performance.now()
  const c=canvas(img.naturalWidth*dpr,img.naturalHeight*dpr)
  c.getContext('2d').drawImage(img,0,0,c.width,c.height)
  return {c,load:loaded-start,raster:performance.now()-loaded}
}
function rotatePoint(x,y,ax,ay,a){
  const s=Math.sin(rad(a)),c=Math.cos(rad(a))
  return [ax+(x-ax)*c-(y-ay)*s,ay+(x-ax)*s+(y-ay)*c]
}
export function supportTarget(held,weapon,tool,mode,x,y,angle){
  if(!held)return null
  if(tool ? !['extinguisher','barbell','valve'].includes(mode) : !weapon?.support)return null
  const grip=tool?[10,17]:weapon.grip
  const support=tool?[18,12]:weapon.support
  const scale=tool ? .64 : .46
  const offset=rotatePoint((support[0]-grip[0])*scale,(support[1]-grip[1])*scale,0,0,angle)
  return [x+offset[0],y+offset[1]]
}
export class Renderer{
  constructor(cat,dpr){
    this.cat=cat;this.d=dpr;this.sources=new Map();this.timings=[]
    this.groups=new SurfaceCache(2*1048576,96);this.strips=new SurfaceCache(8*1048576,48)
    this.remaining=2;this.draws=0;this.bakes=0;this.baking=0
    this.looks=new Map(cat.looks.map(v=>[v.id,v]));this.weapons=new Map(cat.weapons.map(v=>[v.id,v]))
  }
  async prepare(mode,special=false){
    const urls=mode==='A'||special?Array.from({length:6},(_,i)=>'person-'+i+'-anim'):[]
    if(mode!=='A')urls.push('parts')
    await Promise.all(urls.filter(key=>!this.sources.has(key)).map(async key=>{
      const {c,load,raster:ms}=await raster('assets/'+key+'.svg',this.d)
      this.sources.set(key,c);this.timings.push({key,load,raster:ms})
    }))
  }
  beginFrame(){this.remaining=2;this.draws=0;this.bakes=0}
  stats(){
    const sources=[...this.sources.values()]
    return {textures:sources.length+this.groups.map.size+this.strips.map.size,
      bytes:sources.reduce((n,c)=>n+c.width*c.height*4,0)+this.groups.bytes+this.strips.bytes,
      cacheBytes:this.groups.bytes+this.strips.bytes,hits:this.groups.hits+this.strips.hits,
      misses:this.groups.misses+this.strips.misses,evictions:this.groups.evictions+this.strips.evictions}
  }
  dispose(){this.groups.clear();this.strips.clear();for(const c of this.sources.values())c.width=c.height=1;this.sources.clear()}
  blit(ctx,...args){ctx.drawImage(...args);if(this.baking)this.bakes++;else this.draws++}
  part(ctx,key,x,y,w,h){
    const r=this.cat.parts[key]
    if(!r)throw Error('缺少图层 '+key)
    this.blit(ctx,this.sources.get('parts'),r[0]*this.d,r[1]*this.d,r[2]*this.d,r[3]*this.d,x,y,w??r[2],h??r[3])
  }
  cached(ctx,cache,key,w,h,x,y,paint){
    const tile=cache.get(key,w*this.d,h*this.d,c=>{
      this.baking++;c.scale(this.d,this.d)
      try{paint(c)}finally{this.baking--}
    })
    this.blit(ctx,tile,x,y,w,h)
  }
  segment(c,key,from,to,thickness){
    const dx=to[0]-from[0],dy=to[1]-from[1],len=Math.hypot(dx,dy)
    c.save();c.translate(...from);c.rotate(Math.atan2(dy,dx))
    this.part(c,key,-1.2,-thickness/2,len+2.4,thickness);c.restore()
  }
  limb(c,a,b,bend,upper,lower,w){
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.max(.01,Math.hypot(dx,dy))
    const elbow=[(a[0]+b[0])/2-dy/len*bend,(a[1]+b[1])/2+dx/len*bend]
    this.segment(c,upper,a,elbow,w);this.segment(c,lower,elbow,b,w*.86)
  }
  paint(c,app,id,k,grouped,disabled,overlay){
    const show=key=>!disabled?.has(key)
    const legFrame=k,legs=ACTIONS[id]
    if(overlay){id=overlay.id;k=overlay.frame}
    const look=this.looks.get(app.look),clip=ACTIONS[id]
    const [hx,hy,angle,lean,lift,tilt]=clip.poses[k],near=[hx,hy]
    const dy=lift+(overlay?legs.poses[legFrame][4]:0)
    const bodyPoint=(x,y)=>{const a=rotatePoint(x,y,16,37,lean);return [a[0],a[1]+dy]}
    const turn=id==='turn'?[1,.48,-.48,-1][k]:1
    c.save();c.translate(FOOT[0],FOOT[1]);c.scale(turn,1)
    if(id==='death'){
      c.translate([0,-1,-7,-15][k],[0,-3,-9,-13][k]);c.rotate(rad([0,18,55,83][k]))
    }
    c.translate(-16,-54)
    let left=[10,49],right=[20,49]
    if(legs.feet==='stride'||legs.feet==='vault'){
      left=[[4,49],[10,46],[23,49],[15,45]][legFrame];right=[[24,49],[17,45],[5,49],[12,46]][legFrame]
      if(legs.feet==='vault'&&legFrame===2){left=[9,40];right=[23,43]}
    }else if(['brace','fall'].includes(legs.feet)){left=[7,49];right=[22,49]}
    for(const [i,pt] of [left,right].entries()){
      if(show('legs'))this.limb(c,bodyPoint(12+i*6,36),pt,-1.5,'leg'+app.trousers,'leg'+app.trousers,7)
      if(show('boots'))this.part(c,'boot'+app.boots,pt[0]-3.7,pt[1]-4.3,9.2,6.9)
    }
    const weapon=this.weapons.get(app.weapon),isTool=!['carry','ready','strike','stow','empty','fist'].includes(clip.mode)
    const held=show('prop')&&(isTool?'tool-'+clip.mode:weapon&&['carry','ready','strike'].includes(clip.mode)?weapon.id:null)
    const supporting=supportTarget(held,weapon,isTool,clip.mode,hx,hy,angle)
    const scale=isTool ? .64 : .46
    const socket=isTool?[10,17]:weapon?.grip??[22,23]
    const far=supporting??(clip.mode==='fist'?[22,27]:bodyPoint(23,34))
    if(show('arms')){
      this.limb(c,bodyPoint(20,25),far,-1.5,'sleeve'+look.base,'arm'+app.skin,5.9)
      this.part(c,'hand'+app.skin,far[0]-2.4,far[1]-2.5,5,5)
    }
    c.save();c.translate(0,dy);c.translate(16,37);c.rotate(rad(lean));c.translate(-16,-37)
    const torso=g=>{
      if(show('body'))this.part(g,'torso'+look.base,0,0)
      if(show('coat')&&app.coat!=='none')this.part(g,app.coat,8,4,16.64,21.76)
      if(show('armor')&&app.armor!=='none')this.part(g,app.armor,9,7,13,11)
    }
    if(grouped)this.cached(c,this.groups,'t/'+[look.base,app.coat,app.armor].join('/'),32,28,0,18,torso)
    else{c.save();c.translate(0,18);torso(c);c.restore()}
    c.translate(16,21);c.rotate(rad(tilt-lean*.6));c.translate(-16,-21)
    const head=g=>{
      if(show('hair')&&this.cat.parts['back'+app.hair])this.part(g,'back'+app.hair,0,0)
      if(show('face'))this.part(g,'face'+app.face+'-'+app.skin,0,0)
      if(show('hair'))this.part(g,'hair'+app.hair,0,0)
      if(show('hair')&&look.id.startsWith('crew-'))this.part(g,look.id,0,0)
    }
    if(grouped)this.cached(c,this.groups,'h/'+[app.look,app.face,app.hair,app.skin].join('/'),32,28,0,0,head)
    else head(c)
    c.restore()
    if(show('prop')&&clip.mode==='stow'&&weapon){
      c.save();c.translate(10,34);c.rotate(rad(85));this.part(c,weapon.id,-9,-9,25,14);c.restore()
    }
    if(show('arms'))this.limb(c,bodyPoint(10,25),near,2.4,'sleeve'+look.base,'arm'+app.skin,6.4)
    if(held){
      c.save();c.translate(hx,hy);c.rotate(rad(angle));c.scale(scale,scale)
      const toss=clip.mode==='token'&&k===2?-12:0
      this.part(c,held,-socket[0],-socket[1]+toss)
      if(show('fx')&&k===2&&['pistol','rifle','heavy'].includes(id))this.part(c,'flash',34,-18,13,13)
      if(show('fx')&&id==='fire'&&(k===1||k===2))this.part(c,'spray',14,-19,22,12)
      c.restore()
    }
    if(show('arms')){
      if(supporting)this.part(c,'hand'+app.skin,far[0]-2.3,far[1]-2.3,4.8,4.8)
      this.part(c,'hand'+app.skin,hx-2.8,hy-2.8,5.7,5.7)
    }
    c.restore()
    return {wrist:near,support:supporting,angle,turn}
  }
  draw(ctx,app,requested,index,flip,mode,disabled,upper){
    const r=resolve(this.cat,app,requested)
    if(!Number.isInteger(index)||index<0||index>=r.columns.length)throw new RangeError('动画帧索引超出动作范围')
    const k=r.columns[index]
    const overlay=upper&&!r.special&&['idle','walk'].includes(r.id)&&['guard','medical'].includes(upper.id)&&
      Number.isInteger(upper.frame)&&upper.frame>=0&&upper.frame<4?upper:null
    ctx.save();ctx.scale(flip?-1:1,1);ctx.translate(-FOOT[0],-FOOT[1])
    if(mode==='A'||r.special){
      const look=this.looks.get(app.look)
      const base=app.life==='pregnant'?(look.base|1):look.base
      const row=r.row??originalRows[r.id]??0
      this.blit(ctx,this.sources.get('person-'+base+'-anim'),k*32*this.d,row*54*this.d,32*this.d,54*this.d,24,12,32,54)
    }else if(mode==='D'&&!disabled?.size&&!overlay){
      const key=JSON.stringify(app)+'/'+r.id
      if(!this.strips.map.has(key)&&this.remaining<=0){
        this.paint(ctx,app,r.id,k,false);ctx.restore();return
      }
      if(!this.strips.map.has(key))this.remaining--
      const strip=this.strips.get(key,W*4*this.d,H*this.d,g=>{
        this.baking++;g.scale(this.d,this.d)
        try{for(let i=0;i<4;i++){g.save();g.translate(i*W,0);this.paint(g,app,r.id,i,false);g.restore()}}finally{this.baking--}
      })
      this.blit(ctx,strip,k*W*this.d,0,W*this.d,H*this.d,0,0,W,H)
    }else this.paint(ctx,app,r.id,k,(mode==='C'||!!overlay)&&!disabled?.size,disabled,overlay)
    ctx.restore()
  }
}
