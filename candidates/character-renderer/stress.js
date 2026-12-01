import {Stage} from './stage.js'
import {choosePlan} from './policy.js'
const $=id=>document.getElementById(id)
const cat=await (await fetch('catalog.json')).json()
const stage=await Stage.create($('mount'),cat)
let seed=17,queue=Promise.resolve()
const query=new URLSearchParams(location.search)
$('mode').value=['A','B','C','D'].includes(query.get('mode'))?query.get('mode'):'B'
if(['1','2','3'].includes(query.get('dpr')))$('dpr').value=query.get('dpr')
if(['8','16','32','64','96'].includes(query.get('n')))$('n').value=query.get('n')
const read=()=>({mode:$('mode').value,n:+$('n').value,dpr:+$('dpr').value,same:!!$('same').value,storm:$('storm').value,
  cull:$('cull').checked,pan:+$('pan').value,motion:$('motion').checked,seed})
function apply(){const opts=read();queue=queue.then(()=>stage.configure(opts));return queue}
for(const el of document.querySelectorAll('select,input'))el.onchange=apply
$('random').onclick=()=>{seed=Math.floor(Math.random()*9000);apply()}
$('measure').onclick=async()=>{
  const controls=[...document.querySelectorAll('button,input,select')]
  controls.forEach(c=>c.disabled=true)
  try{await queue;$('report').textContent=JSON.stringify(await stage.measure(read(),120),null,2)}
  finally{controls.forEach(c=>c.disabled=false)}
}
await apply()
window.crowd=stage
$('recommend').onclick=async()=>{
  const o=read(),result=choosePlan({dpr:o.dpr,visibleCount:stage.live?.visible??o.n,
    workingSet:o.same?Math.min(16,o.n):stage.live?.visible??o.n,equipmentChanges:o.storm==='equip'})
  $('mode').value=result.mode;$('dpr').value=result.dpr;await apply()
  $('report').textContent=result.reason
}
setInterval(()=>{
  const s=stage.live
  if(s)$('stats').textContent='绘制 '+s.visible+' 人　屏幕 blit '+s.blits+'　缓存内 blit '+s.bakes+'　人物纹理 '+s.textures+'　估算 '+(s.bytes/1048576).toFixed(2)+' MiB　绘制 '+s.drawMs.toFixed(2)+' ms'
},350)
