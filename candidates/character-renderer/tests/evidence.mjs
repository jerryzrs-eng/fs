import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const base=process.env.LAB_URL||'http://127.0.0.1:3127/'
const dest=name=>fileURLToPath(new URL('../evidence/'+name,import.meta.url))
const b=await chromium.launch()
try{
  const p=await b.newPage({viewport:{width:1200,height:820}})
  await p.goto(base)
  await p.waitForFunction(()=>document.querySelector('#stats').textContent)
  await p.selectOption('#look','crew-hood')
  await p.selectOption('#coat','coat-shale')
  await p.selectOption('#action','heavy')
  await p.click('#next')
  await p.check('#anchors')
  await p.waitForTimeout(180)
  await p.screenshot({path:dest('editor.png'),fullPage:true})
  await p.goto(base+'stress.html?n=96&mode=D')
  await p.waitForFunction(()=>window.crowd?.live?.visible===96)
  await p.waitForTimeout(600)
  await p.screenshot({path:dest('crowd.png')})
  await p.goto(base+'catalog.json')
  const video=await p.evaluate(async()=>{
    const {Renderer,preset}=await import('./renderer.js')
    const {ACTIONS,poseIndex}=await import('./actions.js')
    const cat=await (await fetch('catalog.json')).json(),r=new Renderer(cat,3)
    await r.prepare('B')
    const cv=document.createElement('canvas');cv.width=960;cv.height=420
    const g=cv.getContext('2d')
    const cast=[6,9,13,17].map((n,i)=>({...preset(cat,n),coat:cat.coats[[7,16,23,28][i]].id,
      armor:i%2?'strap':'none',weapon:cat.weapons[[0,10,18,27][i]].id}))
    const sequence=[['idle','walk','walk','idle'],['power','medical','fire','diner'],['train-S','train-C','train-P','train-L'],
      ['melee','pistol','rifle','heavy'],['hit','death','guard','turn']]
    const names=['值班与巡行','生产与抢险','七维训练','四类持械','反馈与收势']
    function frame(t){
      const phase=Math.min(4,Math.floor(t/2400)),within=t%2400
      g.fillStyle='#f1efdf';g.fillRect(0,0,960,420);g.fillStyle='#28493f';g.fillRect(0,0,960,65)
      g.fillStyle='#e7d8b3';g.font='bold 24px serif';g.fillText('岚谷前哨　/　'+names[phase],28,40)
      for(let i=0;i<4;i++){
        const x=i*232+27,action=sequence[phase][i]
        g.fillStyle=i%2?'#dce3d5':'#e1e4d6';g.fillRect(x,84,210,252)
        g.fillStyle='#a8b7a5';g.fillRect(x+14,310,182,1)
        g.save();g.translate(x+100,320);g.scale(3.75,3.75);r.beginFrame()
        r.draw(g,cast[i],action,poseIndex(within,action,4,phase===3),false,'B');g.restore()
        g.fillStyle='#2f4b42';g.font='bold 18px serif';g.fillText(cat.looks.find(p=>p.id===cast[i].look).name,x+4,365)
        g.font='15px sans-serif';g.fillText(ACTIONS[action].label,x+4,391)
      }
      return phase
    }
    frame(0)
    const stream=cv.captureStream(24),rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:1400000})
    const chunks=[];rec.ondataavailable=e=>chunks.push(e.data)
    const done=new Promise(resolve=>rec.onstop=resolve)
    rec.start()
    await new Promise(resolve=>{
      const start=performance.now()
      function tick(t){const elapsed=t-start;frame(elapsed);if(elapsed<12000)requestAnimationFrame(tick);else resolve()}
      requestAnimationFrame(tick)
    })
    rec.stop();await done;stream.getTracks().forEach(t=>t.stop())
    const bytes=new Uint8Array(await new Blob(chunks).arrayBuffer())
    frame(7850)
    const portrait=cv.toDataURL('image/png').split(',')[1]
    r.dispose()
    return {bytes:Array.from(bytes),portrait}
  })
  const temp=join(tmpdir(),'ridgepost-character-reel.webm')
  await writeFile(temp,Buffer.from(video.bytes))
  await writeFile(dest('actions.png'),Buffer.from(video.portrait,'base64'))
  execFileSync('ffmpeg',['-v','error','-y','-i',temp,'-an','-c:v','libx264','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',dest('actions.mp4')])
}finally{await b.close()}
