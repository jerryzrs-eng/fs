'use strict'
const {items,hand}=window.LIBRARY
const $=id=>document.getElementById(id)
const byId=new Map(items.map(item=>[item.id,item]))
const categories=['设施','探索','武器','服装','变异生物','人形敌人','居民']
let current, frame=0, timer=null

function options(id,pairs){
  $(id).replaceChildren(...pairs.map(([value,label])=>new Option(label,value)))
}
function plate(file,column,row,scale){
  const [w,h]=file.frame || [file.width,file.height]
  const el=document.createElement('span')
  el.className='plate'
  el.style.width=w*scale+'px'
  el.style.height=h*scale+'px'
  const img=new Image()
  img.alt=''
  img.src=file.file
  Object.assign(img.style,{width:file.width*scale+'px',height:file.height*scale+'px',left:-column*w*scale+'px',top:-row*h*scale+'px'})
  el.append(img)
  return el
}
function stop(){
  clearTimeout(timer)
  timer=null
  $('play').textContent='播放'
}
function browse(category){
  for(const btn of $('nav').children) btn.classList.toggle('active',btn.dataset.key===category)
  const entries=items.filter(item=>item.category===category)
  $('gallery').replaceChildren(...entries.map(item=>{
    const file=item.icon || item.atlas
    const [w,h]=file.frame || [file.width,file.height]
    const btn=document.createElement('button')
    btn.className='tile'
    btn.dataset.key=item.id
    btn.append(plate(file,0,0,Math.min(90/w,57/h)),document.createTextNode(item.name))
    btn.onclick=()=>select(item)
    return btn
  }))
  select(entries[0])
}
function select(item){
  stop()
  current=item
  frame=0
  $('kind').textContent=item.category+'　/　'+item.family
  $('name').textContent=item.name
  for(const btn of $('gallery').children) btn.setAttribute('aria-pressed',String(btn.dataset.key===item.id))
  const modes=[]
  if(item.icon) modes.push(['icon',item.atlas?'库存图标':'场景'])
  if(item.atlas) modes.push(['atlas','图集单帧'])
  if(['武器','服装','居民'].includes(item.category)){
    modes.push(['compose','组合试装'])
    $({武器:'weapon',服装:'coat',居民:'crew'}[item.category]).value=item.id
  }
  options('mode',modes)
  $('modeLabel').hidden=modes.length===1
  $('zoom').value=item.icon && !item.atlas?'2':'3'
  changeMode()
}
function changeMode(){
  stop()
  frame=0
  const composite=$('mode').value==='compose'
  const states=composite?['待机','移动']:(current.states || [])
  options('state',states.map((s,i)=>[i,s]))
  $('compose').hidden=!composite
  $('animation').hidden=$('mode').value==='icon'
  $('qualityLabel').hidden=$('mode').value!=='icon' || !current.atlas
  draw()
}
function draw(){
  const mode=$('mode').value
  const row=Number($('state').value)||0
  const scale=Number($('zoom').value)
  const root=$('drawing')
  root.replaceChildren()
  root.classList.toggle('icon',!$('qualityLabel').hidden)
  root.style.setProperty('--quality',['#84977c','#548e8c','#bd9953'][$('quality').selectedIndex])
  const files=[]
  function layer(file,offset=0,atlasRow=row){
    const el=plate(file,file.frame?frame:0,file.frame?atlasRow:0,scale)
    Object.assign(el.style,{position:'absolute',left:offset*scale+'px',top:0})
    root.append(el)
    if(!files.includes(file)) files.push(file)
  }
  let w,h,anchor
  if(mode==='compose'){
    w=48; h=54; anchor=[24,54]
    const resident=byId.get($('crew').value)
    if($('coat').value){
      layer(resident.atlas,8,resident.layerRows.base+row)
      layer(byId.get($('coat').value).atlas,8)
      layer(resident.atlas,8,resident.layerRows.front+row)
    }else{
      layer(resident.atlas,8)
    }
    if($('weapon').value) layer(byId.get($('weapon').value).atlas)
  }else{
    const file=mode==='icon'?current.icon:current.atlas
    ;[w,h]=file.frame || [file.width,file.height]
    layer(file)
    anchor=mode==='icon' && current.atlas?null:current.anchor
  }
  root.style.width=w*scale+'px';root.style.height=h*scale+'px'
  $('counter').textContent=(frame+1)+' / 4'
  const info=[['资源编号',current.id],['逻辑尺寸',w+' × '+h],['图集尺寸',files.map(f=>f.width+' × '+f.height).join(' + ')],['图集帧数',files.map(f=>f.frame?f.columns*f.rows:1).join(' + ')],['SVG 字节',files.map(f=>f.bytes.toLocaleString()).join(' + ')],['定位锚点',anchor?anchor.join(', '):'库存卡居中']]
  if(current.grip || (mode==='compose' && $('weapon').value)){
    info.push(['源稿握点','22, 23'])
    if(mode!=='icon'){
      const pos=hand[['idle','walk','stowed'][row]][frame]
      info.push(['持械帧握点',(pos[0]+8).toFixed(1)+', '+pos[1]+' · '+pos[2]+'°'])
    }
  }
  if(mode!=='icon') info.push(['播放速度',(mode==='compose'?[4,8]:current.fps)[row]+' fps'])
  $('meta').replaceChildren(...info.flatMap(([a,b])=>['dt','dd'].map((tag,i)=>{
    const node=document.createElement(tag);node.textContent=i?b:a;return node
  })))
}
function play(){
  if(timer!==null){stop();return}
  const row=Number($('state').value)
  const compose=$('mode').value==='compose'
  const loop=compose || current.loop[row]
  const fps=compose?[4,8][row]:current.fps[row]
  if(!loop && frame===3){frame=0;draw()}
  $('play').textContent='暂停'
  function tick(){
    if(!loop && frame===3){stop();return}
    frame=(frame+1)%4
    draw()
    timer=setTimeout(tick,1000/fps)
  }
  timer=setTimeout(tick,1000/fps)
}
for(const [id,cat] of [['crew','居民'],['coat','服装'],['weapon','武器']]){
  const choices=items.filter(i=>i.category===cat).map(i=>[i.id,i.name])
  if(id!=='crew') choices.unshift(['','无'])
  options(id,choices);$(id).onchange=draw
}
$('total').textContent=items.length+' 项'
for(const category of categories){
  const btn=document.createElement('button')
  btn.textContent=category
  btn.dataset.key=category
  btn.onclick=()=>browse(category)
  $('nav').append(btn)
}
$('theme').onchange=()=>$('stage').classList.toggle('dark',$('theme').value==='dark')
$('mode').onchange=changeMode
$('state').onchange=()=>{stop();frame=0;draw()}
$('play').onclick=play
for(const [id,delta] of [['prev',3],['next',1]]) $(id).onclick=()=>{stop();frame=(frame+delta)%4;draw()}
$('quality').onchange=$('zoom').onchange=draw
browse(categories[0])
