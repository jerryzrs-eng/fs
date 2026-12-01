import assert from 'node:assert/strict'
import {writeFile,readFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
const base=process.env.LAB_URL||'http://127.0.0.1:3127/'
const report={}
for(const engine of [chromium,webkit]){
  const browser=await engine.launch({executablePath:engine===webkit?process.env.WEBKIT_BINARY:undefined})
  const data={cold:{},errors:[]};report[engine.name()]=data
  try{
    for(const mode of ['A','B','C','D']){
      const context=await browser.newContext({viewport:{width:956,height:540}})
      const page=await context.newPage()
      await page.goto(base+'stress.html?mode='+mode+'&dpr=2&n=96')
      data.cold[mode]=await page.evaluate(async()=>{
        return new Promise(resolve=>{
          function check(){
            const s=window.crowd
            if(!s?.live){requestAnimationFrame(check);return}
            resolve({navigationToFirstObservedFrameMs:Math.round(performance.now()),visible:s.live.visible,mode:s.o.mode,
              sample:s.renderer.timings})
          }check()
        })
      })
      assert.equal(data.cold[mode].mode,mode)
      assert.equal(data.cold[mode].visible,96)
      if(mode==='B'){
        if(engine===chromium){
          const cdp=await context.newCDPSession(page)
          await cdp.send('Page.setWebLifecycleState',{state:'frozen'})
          await new Promise(r=>setTimeout(r,800))
          await cdp.send('Page.setWebLifecycleState',{state:'active'})
          const seq=await page.evaluate(()=>crowd.frame)
          await page.waitForFunction(n=>crowd.frame>n,seq)
          data.freezeThaw=true
        }
        await page.goto(base+'index.html')
        await page.goBack()
        await page.waitForFunction(()=>window.crowd?.live)
        data.historyReturn=await page.evaluate(()=>({visible:crowd.live.visible,clock:crowd.clock}))
      }
      await context.close()
    }
    const page=await browser.newPage()
    page.on('pageerror',error=>data.errors.push(error.message))
    await page.goto(base)
    await page.waitForFunction(()=>document.querySelector('#stats').textContent)
    await page.selectOption('#coat','coat-shale')
    await page.selectOption('#action','heavy')
    await page.click('#prev');await page.click('#next')
    await page.click('#flip')
    const original=await page.locator('#json').inputValue()
    const download=page.waitForEvent('download')
    await page.click('details summary');await page.click('#export')
    const file=await download
    assert.deepEqual(JSON.parse(await readFile(await file.path(),'utf8')),JSON.parse(original))
    await page.selectOption('#look','look-0')
    await page.locator('#file').setInputFiles({name:'appearance.json',mimeType:'application/json',buffer:Buffer.from(original)})
    await page.waitForFunction(()=>document.querySelector('#error').textContent.includes('已还原'))
    assert.equal(await page.locator('#json').inputValue(),original)
    await page.fill('#json','{"version":999}')
    await page.click('#import')
    assert.match(await page.locator('#error').textContent(),/失败/)
    assert.equal(await page.locator('#coat').inputValue(),'coat-shale')
    await page.selectOption('#life','child')
    await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('避险'))
    assert.ok(await page.locator('#weapon').isDisabled())
    await page.selectOption('#life','adult')
    await page.selectOption('#action','walk')
    await page.selectOption('#upper','guard')
    await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('独立时钟'))
    await page.selectOption('#mode','D');await page.selectOption('#compare','1x')
    await page.selectOption('#dpr','3')
    await page.waitForFunction(()=>document.querySelector('#legend').textContent.includes('3×')&&document.querySelector('#refLegend').textContent.includes('1×'))
    await page.click('#layers label:first-child input')
    await page.waitForFunction(()=>document.querySelector('#contract').textContent.includes('隐藏'))
    assert.deepEqual(data.errors,[])
    data.roundTrip=true;data.protected=true;data.partialMotion=true
  }finally{await browser.close()}
}
await writeFile(new URL('interfaces.json',import.meta.url),JSON.stringify(report,null,2)+'\n')
console.log('UI, lifecycle and cold-start checks passed')
