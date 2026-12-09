import { expect, test, type Page } from '@playwright/test'
import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { createGame, perform, receiveItem, advance } from '../../src/systems/game'
import { startRaid } from '../../src/systems/raids'
import { encodeSave } from '../../src/storage/codec'
import type { State } from '../../src/core/types'
import { boot, closePanel, openPanel, snapshot } from './helpers'

const epoch=1_800_000_000_000
const evidence=process.env.RAID_VISUAL_EVIDENCE
test.use({video:evidence?{mode:'on',size:{width:956,height:440}}:'off'})
type View = {
  phase:string; state:string; level:number; hp:number; maxHp:number; roomId:string|null; targetId:string|null
  enemies:{id:string;hp:number;x:number;y:number;pose:string;visible:boolean}[]
}
async function view(page:Page):Promise<View> {
  return page.locator('#world').evaluate(el=>JSON.parse((el as HTMLElement).dataset.layout!).raid)
}
async function load(page:Page,s:State) {
  await openPanel(page,'settings')
  await page.locator('[data-import]').setInputFiles({name:'raid-v6.json',mimeType:'application/json',buffer:Buffer.from(encodeSave(s))})
  await page.locator('[data-action=confirm-import]').click()
  await expect(page.locator('#panels')).toBeHidden()
  await expect.poll(async()=>(await snapshot(page)).lastTick).toBe(s.lastTick)
}
function stage(guards:boolean) {
  const s=createGame(epoch)
  s.tutorial=99
  for (const p of s.residents) expect(perform(s,{type:'assign',residentId:p.id,roomId:null}).ok).toBe(true)
  if (guards) {
    const defender=s.residents[0]
    const destination=s.rooms.find(r=>r.kind==='quarters')!
    for (const command of [
      {type:'assign',residentId:defender.id,roomId:destination.id},
      {type:'equipItem',residentId:defender.id,itemId:s.items[0].id},
    ] as const) expect(perform(s,command).ok).toBe(true)
    expect(receiveItem(s,'beaconCaster').ok).toBe(true)
    expect(perform(s,{type:'equipItem',residentId:defender.id,itemId:s.items.at(-1)!.id}).ok).toBe(true)
  }
  expect(startRaid(s,2).ok).toBe(true)
  return s
}
function atPhase(predicate:(s:State)=>boolean,guards=true) {
  const s=stage(guards)
  for (let step=0;step<250;step++) {
    if (predicate(s)) return s
    advance(s,s.lastTick+1000,false)
  }
  throw new Error('Expected committed raid state was never reached')
}
const url=(mode:string)=> (process.env.RAID_GAME_URL??'/')+'?qa=1&presentation='+mode

test('正式外袭视图读取门体等级、真实升降井、动画关闭和撤离清理',async({page})=>{
  test.setTimeout(120_000)
  await page.clock.setFixedTime(epoch)
  await boot(page,url('classic'))
  await expect.poll(async()=>(await view(page)).state).toBe('normal')
  const idle=createGame(epoch), gate=idle.rooms.find(r=>r.kind==='entrance')!
  idle.tutorial=99; idle.resources.credits=1800
  for (const hp of [100,200,350]) {
    if (hp>100) expect(perform(idle,{type:'upgrade',roomId:gate.id,expectedLevel:gate.level}).ok).toBe(true)
    await load(page,idle)
    await expect.poll(async()=>(await view(page)).maxHp).toBe(hp)
    expect((await view(page)).level).toBe(gate.level)
  }
  const moving=atPhase(s=>{
    const r=s.raid
    return !!r && r.phase==='moving' && s.rooms.find(p=>p.id===r.roomId)?.y!==s.rooms.find(p=>p.id===r.targetId)?.y && r.remaining===2
  })
  await page.clock.setFixedTime(moving.lastTick)
  await load(page,moving)
  await expect.poll(async()=>(await view(page)).targetId).toBe(moving.raid!.targetId)
  const origin=moving.rooms.find(r=>r.id===moving.raid!.roomId)!
  const dest=moving.rooms.find(r=>r.id===moving.raid!.targetId)!
  expect(origin.kind).toBe('lift'); expect(dest.kind).toBe('lift')
  for (const person of (await view(page)).enemies) {
    expect(person.x).toBe((origin.x+.5)*120)
    expect(person.y).toBeGreaterThan(Math.min(origin.y,dest.y)*116+106)
    expect(person.y).toBeLessThan(Math.max(origin.y,dest.y)*116+106)
  }
  await openPanel(page,'settings')
  await page.locator('#presentation-mode').selectOption('v2')
  await page.locator('[data-motion="off"]').click()
  await closePanel(page)
  expect(await snapshot(page)).toEqual(moving)
  expect((await view(page)).enemies.map(e=>e.id)).toEqual(moving.raid!.enemies.map(e=>e.id))
  const escaped=atPhase(s=>{const probe=structuredClone(s);advance(probe,s.lastTick+1000,false);return probe.raid?.outcome==='escaped'},false)
  await page.clock.setFixedTime(escaped.lastTick)
  await load(page,escaped)
  await expect.poll(async()=>(await view(page)).roomId).toBe(escaped.raid!.roomId)
  await page.clock.setFixedTime(escaped.lastTick+1000)
  await expect.poll(async()=>(await snapshot(page)).raid?.outcome).toBe('escaped')
  await expect.poll(async()=>(await view(page)).enemies.length).toBe(0)
  expect((await view(page)).hp).toBe(100)
})

test.describe('连续实录',()=>{
  test('地表三级门体与地上地下连续攻防',async({page},info)=>{
    test.skip(!evidence || info.project.name!=='landscape-chromium','专用录像采集')
    test.setTimeout(240_000)
    await mkdir(evidence!,{recursive:true})
    const errors:string[]=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.clock.setFixedTime(epoch)
    await boot(page,url('v2'))
    const src=await page.locator('script[src][type=module]').getAttribute('src')
    const js=await page.request.get(new URL(src!,page.url()).href)
    expect(js.ok()).toBe(true)
    const sha=createHash('sha256').update(await js.body()).digest('hex')
    const idle=createGame(epoch); idle.tutorial=99; idle.resources.credits=2000
    const gate=idle.rooms.find(r=>r.kind==='entrance')!
    for (let grade=1;grade<=3;grade++) {
      if (grade>1) expect(perform(idle,{type:'upgrade',roomId:gate.id,expectedLevel:grade-1}).ok).toBe(true)
      await load(page,idle)
      await expect.poll(async()=>(await view(page)).level).toBe(grade)
      await expect(page.locator('#toast')).not.toHaveClass(/show/)
      await page.screenshot({path:evidence+'/surface-gate-lv'+grade+'.png'})
    }
    const initial=stage(true)
    await load(page,initial)
    await expect.poll(async()=>(await view(page)).phase).toBe('warning')
    // Run at one model second per real second from a deterministic scenario.
    await page.evaluate(now=>{const start=performance.now();Date.now=()=>Math.floor(now+performance.now()-start)},epoch)
    const samples:{at:number;phase:string;gateHp:number;room:string|null;to:string|null;view:View}[]=[]
    let sawShaft=false,sawLowerCombat=false,sawVictory=false
    const screen=new Set<string>()
    const started=Date.now()
    while (Date.now()-started<190_000) {
      const s=await snapshot(page),v=await view(page),r=s.raid
      if (!samples.length || samples.at(-1)!.at!==s.lastTick)
        samples.push({at:s.lastTick,phase:r?.phase??'idle',gateHp:r?.gateHp??v.hp,room:r?.roomId??null,to:r?.targetId??null,view:v})
      if (r?.phase==='moving') {
        const from=s.rooms.find(x=>x.id===r.roomId)!,to=s.rooms.find(x=>x.id===r.targetId)!
        if (from.y!==to.y) {sawShaft=true; if (!screen.has('shaft')) {await page.screenshot({path:evidence+'/cross-floor.png'});screen.add('shaft')}}
      }
      if (r?.phase==='combat' && s.rooms.find(x=>x.id===r.roomId)!.y>0) {
        sawLowerCombat=true
        if (!screen.has('fight')) {await page.screenshot({path:evidence+'/guards.png'});screen.add('fight')}
      }
      if (v.state==='damaged' && !screen.has('damage')) {await page.screenshot({path:evidence+'/gate-damage.png'});screen.add('damage')}
      if (s.raidRewards.length) sawVictory=true
      if (sawVictory && !r && v.state==='normal' && !v.enemies.length) break
      await page.waitForTimeout(300)
    }
    await writeFile(evidence+'/timeline.json',JSON.stringify({engine:page.context().browser()?.version(),viewport:page.viewportSize(),entry:src,sha256:sha,
      modelEpoch:epoch,seed:initial.seed,initialSaveSha256:createHash('sha256').update(encodeSave(initial)).digest('hex'),errors,samples},null,2)+'\n')
    expect(sawShaft).toBe(true); expect(sawLowerCombat).toBe(true); expect(sawVictory).toBe(true)
    expect((await view(page)).enemies).toEqual([])
    expect((await view(page)).state).toBe('normal')
    expect(errors).toEqual([])
    const video=page.video()!
    await page.close()
    await video.saveAs(evidence+'/surface-raid.webm')
  })
})
