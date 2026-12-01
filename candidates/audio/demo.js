import {$,connect,camera,ticker,failed} from './shared.js'
async function init(){
  const m=await connect()
  let time=0,last=-1,playing=false,startAt=0,stage=-1,session=0
  const phases=[
    [0,'日常经营','净水间的工人巡表，走廊传来交替的靴声。'],
    [6,'电梯换班','接触器吸合，电梯运行至下层后开门。'],
    [12,'发电间起火','值班员赶到发电间，用水雾扑灭火焰。'],
    [19,'闸口交战','瓦脊獾从闸口扑来，居民就地还击。'],
    [28,'恢复值班','闸口重新封闭，设备与换班曲渐渐回到前景。']
  ]
  function rooms(){
    for(const [x,kind] of [[120,'power'],[425,'water'],[674,'kitchen']])
      void m.play('ambient.'+kind,{owner:kind,x})
  }
  function enter(n){
    stage=n
    $('phase').textContent=phases[n][1];$('caption').textContent=phases[n][2]
    $('world').classList.toggle('moving',n===1)
    $('world').classList.toggle('fighting',n===3)
    $('enemy').hidden=n!==3
    $('fire').hidden=n!==2;$('hose').hidden=true
    m.stop('lift')
    if(n===0||n===4)void m.play('music.daily')
    if(n===1){void m.play('lift.start',{x:275});void m.play('ambient.lift',{owner:'lift',x:275})}
    if(n===2)void m.play('room.fire.start',{x:160})
    if(n===3){void m.play('alarm.invasion');void m.play('music.combat');void m.play('mutant.call',{x:110})}
    if(n===4)void m.play('combat.win')
  }
  function update(){
    if(!playing)return
    const now=performance.now()
    if(document.hidden){
      startAt=now
      $('world').classList.add('idle')
      return
    }
    $('world').classList.remove('idle')
    time+=Math.min(.3,(now-startAt)/1000);startAt=now
    const sec=Math.floor(time)
    if(sec===last)return
    last=sec
    if(sec>=36){end();return}
    const n=phases.reduce((idx,[at],i)=>sec>=at?i:idx,0)
    if(n!==stage)enter(n)
    $('clock').textContent='00:'+String(sec).padStart(2,'0')
    if(n===0||n===4)void m.play('resident.step',{x:80+(sec%4)*18})
    if(sec===9){m.stop('lift');void m.play('lift.arrive',{x:275})}
    if(sec===10)void m.play('lift.open',{x:275})
    if(sec===11)void m.play('lift.close',{x:275})
    if(sec>=14&&sec<18){$('hose').hidden=false;void m.play('fire.suppress',{x:150})}
    if(sec===18){$('hose').hidden=true;$('fire').hidden=true;void m.play('room.fire.end')}
    if(n===3){
      void m.play(['weapon.pistol','enemy.attack','weapon.maul'][sec%3],{x:108})
      void m.play(sec%2?'enemy.hit':'resident.hit',{x:125})
    }
  }
  function end(){
    session++;playing=false;m.stopAll();m.release()
    $('world').className='world idle'
    $('fire').hidden=$('enemy').hidden=$('hose').hidden=true
    $('phase').textContent='值班结束';$('caption').textContent='可以重播值班记录，或选择一个场景试听。'
    $('pause').textContent='暂停'
    stage=last=-1
  }
  function restoreBeds(){
    rooms()
    void m.play(stage===3?'music.combat':'music.daily')
    if(stage===1 && time<9)void m.play('ambient.lift',{owner:'lift',x:275})
  }
  async function start(at){
    const generation=++session
    const ready=m.unlock()
    m.stopAll();stage=last=-1;time=at;playing=true;startAt=performance.now()
    $('pause').textContent='暂停';$('feedback').textContent='正在模拟值班事件'
    update()
    const ok=await ready
    if(generation!==session||!playing)return
    if(ok)restoreBeds()
    else $('feedback').textContent='当前为静音演示；可点「恢复声音」再次启用。'
  }
  $('recover').onclick=async()=>{
    if(await m.unlock()&&playing)restoreBeds()
  }
  $('start').onclick=()=>start(0);$('end').onclick=end
  $('jump').onchange=()=>start(+$('jump').value)
  $('pause').onclick=async()=>{
    if(stage<0)return
    if(playing){playing=false;await m.suspend();$('world').classList.add('idle');$('pause').textContent='继续'}
    else{playing=true;startAt=performance.now();$('pause').textContent='暂停';if(await m.unlock()&&playing)restoreBeds()}
  }
  const resize=camera(m,(x,width)=>{
    const factor=$('stage').clientWidth/width
    $('world').style.transform='scale('+factor+') translate('+(-x)+'px,-58px)'
  })
  new ResizeObserver(resize).observe($('stage'))
  setInterval(update,120)
  ticker(m)
}
init().catch(failed)
