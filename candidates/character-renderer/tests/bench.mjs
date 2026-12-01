import {chromium,webkit} from 'playwright'
import {writeFile} from 'node:fs/promises'
const url=process.env.LAB_URL||'http://127.0.0.1:3127/'
for(const engine of [chromium,webkit]){
  const browser=await engine.launch({executablePath:engine===webkit?process.env.WEBKIT_BINARY:undefined})
  try{
    const page=await browser.newPage({viewport:{width:956,height:540}})
    page.on('pageerror',e=>console.error(e.message))
    await page.goto(url+'stress.html')
    await page.waitForFunction(()=>window.crowd?.live)
    const out={engine:engine.name(),version:browser.version(),runs:[]}
    async function run(label,opts,frames=100,ms=0){
      const result=await page.evaluate(async ([opts,frames,ms])=>window.crowd.measure(opts,frames,ms),[opts,frames,ms])
      out.runs.push({label,...result})
      await writeFile(new URL('./'+engine.name()+'.json',import.meta.url),JSON.stringify(out,null,1)+'\n')
      console.log(engine.name(),label,opts.mode,opts.n,opts.dpr,result.interval.p95,result.cpu.p95)
    }
    for(const mode of ['A','B','C','D']){
      for(const dpr of [1,2,3])await run('density',{mode,n:96,dpr})
      for(const n of [8,16,32,64])await run('population',{mode,n,dpr:2})
      for(const [label,opts] of [['shared',{same:true}],['equip',{storm:'equip'}],['actions',{storm:'action'}],
        ['culled',{pan:530}],['unculled',{pan:530,cull:false}],['still',{motion:false}]]){
        await run(label,{mode,n:96,dpr:2,...opts})
      }
    }
    await run('soak',{mode:'D',n:96,dpr:3,storm:'equip'},120,180000)
    const recovery=await page.evaluate(async()=>{
      const stage=window.crowd
      const before=stage.renderer.stats()
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
      const clockReset=stage.last===0
      stage.destroy()
      return {before,clockReset,after:stage.renderer.stats()}
    })
    out.recovery=recovery
    await writeFile(new URL('./'+engine.name()+'.json',import.meta.url),JSON.stringify(out,null,1)+'\n')
  }finally{await browser.close()}
}
