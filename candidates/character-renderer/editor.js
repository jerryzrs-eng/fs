import {Renderer,preset,parseAppearance,supportTarget} from './renderer.js'
import {ACTIONS,resolve,poseIndex,originalRows} from './actions.js'
const $=id=>document.getElementById(id)
const cat=await (await fetch('catalog.json')).json()
const modes={A:'A · 原版整图',B:'B · 实时分层',C:'C · 头身缓存',D:'D · 动作缓存'}
const layers={body:'身体',face:'五官 / 肤色',hair:'发型 / 头饰',coat:'上装',legs:'下装',boots:'鞋靴',armor:'防护',arms:'前臂 / 手',prop:'工具 / 武器',fx:'前景效果'}
const disabled=new Set(),features=['face','hair','skin','trousers','boots']
let app=preset(cat,6),playing=true,flipped=false,time=0,last=0,frame=0,sequence=0,views=[],ready=false
const options=(id,entries)=>$(id).replaceChildren(...entries.map(([value,label])=>new Option(label,value)))
options('mode',Object.entries(modes));$('mode').value='B'
options('compare',[...Object.entries(modes),['1x','同方案 · 1× 源纹理']]);$('compare').value='A'
options('look',cat.looks.map(v=>[v.id,v.name]))
options('action',Object.entries(ACTIONS).map(([id,v])=>[id,v.label]))
options('coat',[['none','基础制服'],...cat.coats.map(v=>[v.id,v.name])])
options('weapon',[['none','空手'],...cat.weapons.map(v=>[v.id,v.name])])
for(const [key,label,values] of [
 ['face','五官',['山谷','河岸','巡线','灯井','老站','溪湾']],['hair','发型',['工帽','发带','短檐','卷发','侧梳','护目镜']],
 ['skin','肤色',['暖棕','赤陶','杏色','深褐','铜金','浅棕']],['trousers','下装',['苔绿工裤','棕帆布裤','蓝灰制服裤']],['boots','鞋靴',['软底靴','系带靴','灰皮靴']]]){
  const l=document.createElement('label'),sel=document.createElement('select')
  sel.id=key;l.append(label,sel);$('features').append(l);options(key,values.map((v,i)=>[i,v]))
}
for(const [key,text] of Object.entries(layers)){
  const label=document.createElement('label'),check=document.createElement('input')
  check.type='checkbox';check.checked=true;check.onchange=()=>{if(check.checked)disabled.delete(key);else disabled.add(key)}
  label.append(check,text);$('layers').append(label)
}
function sync(){
  for(const key of ['look','life',...features,'coat','weapon','armor'])$(key).value=app[key]
  const name=cat.looks.find(x=>x.id===app.look).name
  $('heading').textContent=name;$('identity').textContent=app.look+'　/　APPEARANCE V1'
  $('json').value=JSON.stringify(app,null,2)
  for(const key of [...features,'coat','weapon','armor'])$(key).disabled=app.life!=='adult'
}
async function setup(){
  const gen=++sequence
  ready=false
  const left=$('mode').value,right=$('compare').value,dpr=+$('dpr').value
  const pairs=[[left,dpr],[right==='1x'?left:right,right==='1x'?1:dpr]]
  const next=await Promise.all(pairs.map(async ([mode,d],i)=>{
    const r=new Renderer(cat,d);await r.prepare(mode,app.life!=='adult')
    return {r,mode,d,canvas:$(i?'reference':'main')}
  }))
  if(gen!==sequence){next.forEach(v=>v.r.dispose());return}
  views.forEach(v=>v.r.dispose());views=next
  for(const v of views){v.canvas.width=300*v.d;v.canvas.height=266*v.d}
  ready=true;last=0
}
function resetTime(){frame=0;time=0;last=0}
for(const key of ['look','life',...features,'coat','weapon','armor'])$(key).onchange=async()=>{
  if(key==='look')app=preset(cat,cat.looks.findIndex(p=>p.id===$('look').value))
  else app={...app,[key]:features.includes(key)?Number($(key).value):$(key).value}
  sync();if(key==='look'||key==='life'){resetTime();await setup()}
}
for(const key of ['dpr','mode','compare'])$(key).onchange=setup
$('action').onchange=()=>{resetTime()
  const id=$('action').value
  const family={melee:'近战',pistol:'手枪',rifle:'步枪',heavy:'重型'}[id]
  if(family&&app.life==='adult'&&!cat.weapons.some(w=>w.id===app.weapon&&w.family===family)){
    app.weapon=cat.weapons.find(w=>w.family===family).id;sync()
  }
}
$('flip').onclick=()=>{flipped=!flipped}
function setPlaying(value){playing=value;$('play').textContent=value?'暂停':'播放'}
$('play').onclick=()=>{if(!playing){const a=resolve(cat,app,$('action').value);if(!ACTIONS[a.id].loop&&frame===a.columns.length-1)resetTime()}setPlaying(!playing);last=0}
for(const [id,dir] of [['prev',-1],['next',1]])$(id).onclick=()=>{
  setPlaying(false)
  const a=resolve(cat,app,$('action').value)
  frame=(frame+dir+a.columns.length)%a.columns.length;time=1000*frame/ACTIONS[a.id].fps
}
async function restore(text){
  try{const next=parseAppearance(cat,JSON.parse(text));app=next;sync();resetTime();await setup();$('error').textContent='已还原外观配置'}
  catch(err){$('error').textContent='导入失败 · '+err.message}
}
$('import').onclick=()=>restore($('json').value)
$('file').onchange=async()=>{if($('file').files[0])await restore(await $('file').files[0].text());$('file').value=''}
$('export').onclick=()=>{
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(app,null,2)],{type:'application/json'}))
  a.href=url;a.download=app.look+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function dot(g,x,y,color){g.fillStyle=color;g.beginPath();g.arc(x,y,.9,0,Math.PI*2);g.fill();g.strokeStyle='#fff';g.lineWidth=.3;g.stroke()}
function guides(g,id,k,special,base){
  dot(g,0,0,'#326a95')
  if(special||base)return
  const p=ACTIONS[id].poses[k]
  g.save()
  if(id==='turn')g.scale([1,.48,-.48,-1][k],1)
  if(id==='death'){g.translate([0,-1,-7,-15][k],[0,-3,-9,-13][k]);g.rotate([0,18,55,83][k]*Math.PI/180)}
  g.translate(-16,-54);dot(g,p[0],p[1],'#c15732')
  const mode=ACTIONS[id].mode,tool=!['carry','ready','strike','stow','empty','fist'].includes(mode)
  const holding=!disabled.has('prop')&&(tool||['carry','ready','strike'].includes(mode))
  const support=supportTarget(holding,cat.weapons.find(w=>w.id===app.weapon),tool,mode,p[0],p[1],p[2])
  if(support)dot(g,...support,'#56853d')
  g.restore()
}
function paint(now){
  requestAnimationFrame(paint)
  if(!ready||document.hidden){last=0;return}
  const requested=$('action').value,a=resolve(cat,app,requested)
  if(playing){
    if(last)time+=Math.min(160,now-last)
    frame=poseIndex(time,a.id,a.columns.length)
    if(!ACTIONS[a.id].loop&&time>=a.columns.length*1000/ACTIONS[a.id].fps)setPlaying(false)
  }
  last=now
  const k=frame%a.columns.length,zoom=+$('zoom').value
  const upperId=$('upper').value
  const overlay=upperId&&!a.special&&['idle','walk'].includes(a.id)?{id:upperId,frame:poseIndex(time,upperId,4)}:null
  for(const [i,v] of views.entries()){
    const g=v.canvas.getContext('2d')
    g.setTransform(v.d,0,0,v.d,0,0);g.clearRect(0,0,300,266)
    g.fillStyle='#607a5830';g.beginPath();g.ellipse(150,235-3*zoom,9*zoom,1.1*zoom,0,0,Math.PI*2);g.fill()
    g.save();g.translate(150,235);g.scale(zoom,zoom);v.r.beginFrame()
    v.r.draw(g,app,requested,k,flipped,v.mode,disabled,overlay)
    if($('anchors').checked){g.scale(flipped?-1:1,1);guides(g,overlay?.id??a.id,overlay?.frame??k,a.special,v.mode==='A')}
    g.restore()
    $(i?'refLegend':'legend').textContent=modes[v.mode]+'　/　'+v.d+'×'+(v.mode==='A'&&!a.special&&originalRows[a.id]===undefined?' · 参考待机':'')
  }
  const s=views[0].r.stats()
  $('frame').textContent=(k+1)+' / '+a.columns.length
  $('stats').textContent='人物纹理 '+s.textures+'　RGBA 估算 '+(s.bytes/1048576).toFixed(2)+' MiB　缓存 '+(s.cacheBytes/1024).toFixed(0)+' KiB　绘制 '+views[0].r.draws+' 次'
  $('notice').textContent=a.special?'特殊体型沿用原图集 · 当前实际动作 '+ACTIONS[a.id].label:
    requested!==a.id?'当前装备映射为 '+ACTIONS[a.id].label:upperId?(overlay?'上身独立时钟 · '+ACTIONS[upperId].label:'上身叠加仅适用于成年待机与行走。'):''
  $('contract').textContent='脚底 (40, 66) · 蓝色　主手 · 朱色　副握点 · 绿色　'+(disabled.size?'隐藏图层时，组合视图按实时部件绘制。':'A 显示对应的 v0.3.1 居民参考。')
}
document.addEventListener('visibilitychange',()=>{last=0})
sync();await setup();requestAnimationFrame(paint)
