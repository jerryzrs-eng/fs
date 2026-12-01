// Run from the checkout with npm ci and a Playwright Chromium installation.
import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
const base=new URL('../',import.meta.url)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined,args:['--no-sandbox']})
const server=createServer(async (req,res)=>{
  const relative=req.url.slice(1)
  if (!/^(index\.html|viewer\.(js|css)|library\.js|svg\/[a-z0-9-]+\.svg)$/.test(relative)) {
    res.writeHead(204).end()
    return
  }
  const type={html:'text/html',css:'text/css',js:'application/javascript',svg:'image/svg+xml'}
  try {
    const data=await readFile(new URL(relative,base))
    res.writeHead(200,{'Content-Type':type[relative.split('.').pop()]+'; charset=utf-8'}).end(data)
  } catch { res.writeHead(404).end() }
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
try {
  const page=await browser.newPage({viewport:{width:1240,height:820},deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text())})
  await page.goto('http://127.0.0.1:'+server.address().port+'/index.html')
  const report=await page.evaluate(async()=>{
    const assets=LIBRARY.items.flatMap(i=>[i.icon,i.atlas].filter(Boolean))
    // Decode every plate at 2×; verify every exported cell has visible pixels.
    for(const file of assets){
      const img=new Image(file.width*2,file.height*2)
      img.src=file.file
      await img.decode()
      const cv=document.createElement('canvas')
      cv.width=img.width;cv.height=img.height
      const ctx=cv.getContext('2d',{willReadFrequently:true})
      ctx.drawImage(img,0,0,img.width,img.height)
      const [w,h]=file.frame || [file.width,file.height]
      for(let y=0;y<file.height;y+=h){
        for(let x=0;x<file.width;x+=w){
          const data=ctx.getImageData(x*2,y*2,w*2,h*2).data
          if(!data.some((v,i)=>i%4===3 && v>100)) throw Error('Empty frame '+file.file+' '+[x,y])
        }
      }
    }
    return {files:assets.length,bytes:assets.reduce((s,f)=>s+f.bytes,0)}
  })
  const category=name=>page.locator('nav').getByRole('button',{name,exact:true}).click()
  const snap=async name=>{
    await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))
    await page.screenshot({path:fileURLToPath(new URL('evidence/'+name+'.png',base))})
  }
  await category('探索')
  await page.getByRole('button',{name:'风蚀加油站'}).click()
  await snap('fuel')
  await category('武器')
  await page.getByRole('button',{name:'峡镜射线枪'}).click()
  await page.selectOption('#quality','传说')
  await snap('inventory')
  await page.selectOption('#mode','compose')
  await page.selectOption('#coat','coat-shale')
  await page.selectOption('#zoom','4')
  await page.selectOption('#theme','dark')
  await page.selectOption('#state','1')
  await page.click('#next')
  assert.equal(await page.locator('#counter').textContent(),'2 / 4')
  assert.equal(await page.locator('#drawing img').count(),4)
  await snap('equipment')
  await category('变异生物')
  await page.selectOption('#state','4')
  await page.click('#play')
  await page.waitForFunction(()=>document.querySelector('#play').textContent==='播放')
  assert.equal(await page.locator('#counter').textContent(),'4 / 4')
  await page.selectOption('#state','2')
  await page.click('#next')
  await snap('fauna')
  await category('居民')
  await page.getByRole('button',{name:'朔北'}).click()
  await page.selectOption('#zoom','4')
  await snap('resident')
  await page.setViewportSize({width:740,height:360})
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.deepEqual(errors,[])
  console.log(report)
} finally {
  server.close()
  await browser.close()
}
