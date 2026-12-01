import {chromium,webkit} from 'playwright'
import {writeFile} from 'node:fs/promises'
const out={}
for(const engine of [chromium,webkit]){
  const b=await engine.launch({executablePath:engine===webkit?process.env.WEBKIT_BINARY:undefined})
  try{
    const p=await b.newPage({viewport:{width:956,height:540}})
    await p.goto((process.env.LAB_URL||'http://127.0.0.1:3127/')+'stress.html')
    await p.waitForFunction(()=>window.crowd?.live)
    out[engine.name()]=[]
    for(const mode of ['A','B','C','D']){
      out[engine.name()].push(await p.evaluate(mode=>crowd.measure({mode,n:96,dpr:2,workload:'legacy'},120),mode))
    }
  }finally{await b.close()}
}
await writeFile(new URL('matched.json',import.meta.url),JSON.stringify(out,null,1)+'\n')
