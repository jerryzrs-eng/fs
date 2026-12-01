import {$,connect,stats,camera,ticker,failed} from './shared.js'
async function init(){
  const m=await connect(), entries=Object.entries(m.catalog)
  let selected,muted=false,timer,round=0,scenarioGeneration=0
  function stopScenario(){
    clearInterval(timer);scenarioGeneration++;m.stopAll()
  }
  function detail(){
    const cue=m.catalog[selected]
    const idx=Number($('variant').value)
    const f=cue.files[Math.max(0,idx)]
    const canvas=$('bars'),pen=canvas.getContext('2d')
    pen.clearRect(0,0,canvas.width,canvas.height)
    pen.fillStyle='#52776b'
    const max=Math.max(...f.envelope,1)
    f.envelope.forEach((value,i)=>{
      const h=Math.max(1,value/max*76)
      pen.fillRect(i*10+1,(canvas.height-h)/2,7,h)
    })
    $('metadata').textContent=[cue.bus, f.seconds.toFixed(2)+' s',f.url.split('.').pop().toUpperCase()+' · 24 kHz · 单声道',(f.bytes/1024).toFixed(1)+' KiB',cue.loop?'循环':'单次','优先级 '+cue.priority].join('　')
  }
  function choose(key){
    selected=key
    const cue=m.catalog[key]
    $('title').textContent=cue.name
    $('code').textContent=key
    $('variant').replaceChildren(...cue.files.map((f,i)=>new Option('版本 '+(i+1),String(i))))
    for(const b of $('list').children)b.classList.toggle('active',b.dataset.event===selected)
    detail()
  }
  function category(cat){
    for(const b of $('categories').children)b.classList.toggle('active',b.textContent===cat)
    const list=entries.filter(([,v])=>v.category===cat)
    $('list').replaceChildren(...list.map(([key,cue])=>{
      const b=document.createElement('button')
      b.textContent=cue.name;b.dataset.event=key;b.onclick=()=>choose(key)
      return b
    }))
    choose(list[0][0])
  }
  for(const cat of ['音乐','环境','设施','战斗','经营','UI','事件']){
    const b=document.createElement('button');b.textContent=cat;b.onclick=()=>category(cat);$('categories').append(b)
  }
  category('音乐');$('variant').onchange=detail
  async function unlock(){
    const ok=await m.unlock()
    $('feedback').textContent=ok?'声音已启用':'系统暂未允许播放，回到前台后再点启用。'
    return ok
  }
  $('unlock').onclick=unlock
  $('audition').onclick=async()=>{
    const key=selected,variant=+$('variant').value
    if(await unlock()){
      const ok=await m.play(key,{owner:'audition',variant})
      $('feedback').textContent=ok?'试听 · '+m.catalog[key].name:'本次未播放，请查看音频状态。'
    }
  }
  $('stop').onclick=()=>{m.stop('audition');m.stop('music')}
  $('suspend').onclick=()=>m.suspend()
  $('pauseMusic').onclick=()=>m.pauseMusic()
  $('resumeMusic').onclick=async()=>{if(await unlock())await m.resumeMusic()}
  $('mute').onclick=()=>{muted=!muted;m.mute(muted);$('mute').textContent=muted?'恢复音量':'静音'}
  for(const [key,title,val] of [['master','总音量',80],['BGM','音乐',55],['Ambient','环境',55],['SFX','游戏音效',80],['UI','界面',72]]){
    const label=document.createElement('label'),input=document.createElement('input')
    input.type='range';input.min=0;input.max=100;input.value=val
    input.oninput=()=>m.volume(key,+input.value/100)
    label.append(title,input);$('mixer').append(label)
  }
  camera(m);ticker(m)
  async function scenario(name){
    stopScenario()
    const gen=scenarioGeneration
    if(!await unlock()||gen!==scenarioGeneration)return
    if(name==='多房间'){
      for(const [i,id] of ['power','water','kitchen','medical'].entries())void m.play('ambient.'+id,{owner:'room'+i,x:i*210+65})
    }else if(name==='连续交战'){
      round=0
      timer=setInterval(()=>{
        if(m.stats().state!=='running'||document.hidden)return
        const x=240+round%3*80
        void m.play(['weapon.blade','weapon.rifle','enemy.attack','resident.hit'][round++%4],{x})
        void m.play('enemy.hit',{x:x+30})
      },150)
    }else if(name==='并发压力'){
      // Reuse a decoded source, fill the budget, then introduce an alarm.
      for(let i=0;i<m.maxVoices+2 && gen===scenarioGeneration;i++)await m.play('ambient.machine',{owner:'rig'+i,x:400})
      if(gen===scenarioGeneration)await m.play('alarm.raid')
    }else{
      await m.play(name==='火灾警报'?'room.fire.start':'alarm.invasion')
    }
    $('feedback').textContent=name+' · '+stats(m)
  }
  for(const name of ['多房间','连续交战','火灾警报','入侵警报','并发压力']){
    const b=document.createElement('button');b.textContent=name;b.onclick=()=>scenario(name);$('scenarios').append(b)
  }
  $('reset').onclick=()=>{stopScenario();m.release();$('feedback').textContent='实例与解码缓存已释放'}
  $('offline').onclick=async()=>{
    const button=$('offline')
    button.disabled=true
    try{
      $('feedback').textContent='正在保存实验室、演示与全部音频…'
      const r=await navigator.serviceWorker.register('./offline.js',{scope:'./'})
      const worker=r.installing||r.waiting||r.active
      if(worker && worker.state!=='activated')await new Promise((resolve,reject)=>{
        worker.addEventListener('statechange',()=>{if(worker.state==='activated')resolve();if(worker.state==='redundant')reject(Error('离线安装中断'))})
      })
      $('feedback').textContent='离线试听已就绪'
    }catch(e){$('feedback').textContent='离线保存失败，请检查空间与 HTTPS / localhost。'}
    finally{button.disabled=false}
  }
}
init().catch(failed)
