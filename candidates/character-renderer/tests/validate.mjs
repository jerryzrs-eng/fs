import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
const b=await chromium.launch()
try{
  const p=await b.newPage()
  await p.goto((process.env.LAB_URL||'http://127.0.0.1:3127/')+'catalog.json')
  const result=await p.evaluate(async()=>{
    const {validate}=await import('./validate.js')
    return validate(await (await fetch('catalog.json')).json())
  })
  await writeFile(new URL('validation.json',import.meta.url),JSON.stringify(result,null,2)+'\n')
  console.log(JSON.stringify(result))
  assert.ok(result.ok)
}finally{await b.close()}
