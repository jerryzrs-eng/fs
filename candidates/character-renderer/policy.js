/** Pure candidate policy. Call once per observation window, then let the host reconfigure. */
export function choosePlan({dpr=2,workingSet,visibleCount,equipmentChanges=false,localOverlay=false,
  specialOnly=false,p95=0,slowWindows=0,secondsSinceResize=Infinity}){
  if(specialOnly)return {mode:'A',dpr,reason:'特殊体型有完整原稿'}
  const lower=p95>25&&slowWindows>=2&&secondsSinceResize>=10&&dpr>1
  const density=lower?dpr-1:dpr
  // Leave room for transition poses and simultaneous arrivals.
  const stripBytes=80*72*4*4*density*density
  const slots=Math.min(48,Math.floor(8*1048576/stripBytes))
  if(localOverlay)return {mode:'C',dpr:density,reason:'独立上下身相位，共用外观层'}
  if(!equipmentChanges&&workingSet<=Math.floor(slots*.8))
    return {mode:'D',dpr:density,reason:'常用动作条可留在预算内'}
  return {mode:'B',dpr:density,reason:equipmentChanges?'换装期间直接绘制共享部件':visibleCount>slots?'可见动作工作集大于缓存':'分散组合按需绘制'}
}
