import {AudioManager} from './runtime/manager.js'
export const $=id=>document.getElementById(id)
export async function connect(){
  const response=await fetch('./catalog.json')
  if(!response.ok)throw Error('声音目录读取失败')
  const catalog=await response.json()
  const mixer=new AudioManager(catalog,new URL('.',import.meta.url))
  // Retained for the laboratory console and automated diagnostics.
  window.labAudio=mixer
  return mixer
}
export function stats(mixer){
  const s=mixer.stats()
  return [s.state,'实例 '+s.voices+'/'+mixer.maxVoices,'节点 '+s.nodes,'解码 '+(s.decodedBytes/1048576).toFixed(1)+' MiB','加载 '+s.loading,'节流 '+s.throttled,'让位 '+s.stolen,'丢弃 '+s.dropped,'失败 '+s.failed].join('　')
}
export function camera(mixer,callback=()=>{}){
  const apply=()=>{
    const x=+$('camera').value,z=+$('zoom').value
    const width=800/z
    mixer.view(x,width)
    $('view').textContent='中心 '+x+' · '+z.toFixed(1)+'×'
    callback(x,width)
  }
  $('camera').oninput=$('zoom').oninput=apply
  apply()
  return apply
}
export function ticker(mixer){
  const timer=setInterval(()=>{$('stats').textContent=stats(mixer)},250)
  window.addEventListener('pagehide',e=>{if(!e.persisted){clearInterval(timer);void mixer.dispose()}},{once:true})
}
export function failed(error){
  $('feedback').textContent='音频未就绪，请检查本地 HTTP 地址和文件。'+error.message
}
