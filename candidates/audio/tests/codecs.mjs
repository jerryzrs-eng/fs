// Compare the same 41.74-second score in four containers, in memory and without HTTP timing.
import {chromium,webkit} from 'playwright'
import {execFileSync} from 'node:child_process'
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=new URL('../',import.meta.url)
const tmp=await mkdtemp(join(tmpdir(),'ridgepost-codecs-'))
const scores={}
try{
  for(const [ext,args] of [['wav',['-c:a','pcm_s16le']],['flac',['-compression_level','8']],['m4a',['-c:a','aac','-b:a','64k']],['ogg',['-c:a','libopus','-b:a','48k']]]){
    const out=join(tmp,'score.'+ext)
    execFileSync('ffmpeg',['-loglevel','error','-i',fileURLToPath(new URL('assets/music-daily.flac',root)),...args,out])
    scores[ext]=(await readFile(out)).toString('base64')
  }
  const report={}
  for(const engine of [chromium,webkit]){
    const browser=await engine.launch({executablePath:engine===webkit?process.env.WEBKIT_BINARY:undefined})
    try{
      const page=await browser.newPage()
      report[engine.name()]=await page.evaluate(async scores=>{
        const ctx=new OfflineAudioContext(1,1,24000)
        const result={}
        for(const [key,encoded] of Object.entries(scores)){
          const src=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
          try{
            const times=[]
            let frames
            for(let i=0;i<5;i++){
              const b=src.slice().buffer
              const start=performance.now()
              const audio=await ctx.decodeAudioData(b)
              times.push(performance.now()-start)
              frames=audio.length
            }
            result[key]={medianMs:Math.round(times.sort((a,b)=>a-b)[2]),frames}
          }catch(e){result[key]={error:e.name}}
        }
        return result
      },scores)
    }finally{await browser.close()}
  }
  await writeFile(new URL('tests/codec-results.json',root),JSON.stringify(report,null,2)+'\n')
  console.log(report)
}finally{await rm(tmp,{recursive:true,force:true})}
