import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
const outcomes={}
for(const engine of [chromium,webkit]){
  const b=await engine.launch({executablePath:engine===webkit?process.env.WEBKIT_BINARY:undefined})
  try{
    const p=await b.newPage()
    await p.goto((process.env.LAB_URL||'http://127.0.0.1:3127/')+'catalog.json')
    const result=await p.evaluate(async()=>{
      const {Renderer,preset,W,H,FOOT}=await import('./renderer.js')
      const cat=await (await fetch('catalog.json')).json()
      const r=new Renderer(cat,2);await r.prepare('B',true)
      const c=document.createElement('canvas');c.width=W*2;c.height=H*2
      const ctx=c.getContext('2d',{willReadFrequently:true})
      function render(a,action,mode='B',flip=false,upper=null,k=2){
        ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,c.width,c.height)
        ctx.setTransform(2,0,0,2,FOOT[0]*2,FOOT[1]*2);r.beginFrame();r.draw(ctx,a,action,k,flip,mode,undefined,upper)
        return ctx.getImageData(0,0,c.width,c.height).data
      }
      function delta(a,b,mirror=false){
        let diff=0,area=0
        for(let i=0;i<a.length;i+=4){
          const j=mirror?(i-i%(c.width*4)+c.width*4-4-i%(c.width*4)):i
          if(a[i+3]||b[j+3]){
            area++
            for(let k=0;k<3;k++)diff+=Math.abs(a[i+k]*a[i+3]/255-b[j+k]*b[j+3]/255)
            diff+=Math.abs(a[i+3]-b[j+3])
          }
        }
        return diff/(4*255*area)
      }
      const app={...preset(cat,8),coat:'coat-shale',weapon:'wp-gorge-lens'}
      let maxStrip=0,maxGroups=0,maxMirror=0
      for(const id of ['walk','rifle','fire','train-P','turn','death']){
        const ref=render(app,id)
        maxStrip=Math.max(maxStrip,delta(ref,render(app,id,'D')))
        maxGroups=Math.max(maxGroups,delta(ref,render(app,id,'C')))
        maxMirror=Math.max(maxMirror,delta(ref,render(app,id,'B',true),true))
      }
      const toolInvariant=delta(render(app,'medical'),render({...app,weapon:'none'},'medical'))===0
      const child={...app,life:'child'}
      const childInvariant=delta(render(child,'evade','B',false,null,1),render({...child,coat:'none',weapon:'none'},'rifle','D',false,null,1))===0
      const armMotion=delta(render(app,'walk','B',false,{id:'guard',frame:0}),render(app,'walk','B',false,{id:'guard',frame:2}))
      const legMotion=delta(render(app,'walk','B',false,{id:'guard',frame:1},0),render(app,'walk','B',false,{id:'guard',frame:1},2))
      r.dispose()
      return {maxStrip,maxGroups,maxMirror,toolInvariant,childInvariant,armMotion,legMotion}
    })
    outcomes[engine.name()]=result;console.log(engine.name(),result)
    assert.ok(result.maxStrip<.04&&result.maxGroups<.04&&result.maxMirror<.04)
    assert.ok(result.toolInvariant&&result.childInvariant&&result.armMotion>.002&&result.legMotion>.002)
  }finally{await b.close()}
}
await writeFile(new URL('pixels.json',import.meta.url),JSON.stringify(outcomes,null,2)+'\n')
