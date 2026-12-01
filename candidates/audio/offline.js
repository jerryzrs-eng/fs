const revision="1e9db274ef00c127"
const files=[
  "art/apple-touch-icon.png",
  "art/diner.svg",
  "art/fauna-tileback.svg",
  "art/fire.svg",
  "art/icon-192.png",
  "art/lab-icon.svg",
  "art/lift.svg",
  "art/person-0-poses.svg",
  "art/power.svg",
  "art/water.svg",
  "assets/alarm-food.wav",
  "assets/alarm-invasion.wav",
  "assets/alarm-power.wav",
  "assets/alarm-raid.wav",
  "assets/alarm-water.wav",
  "assets/ambient-kitchen.flac",
  "assets/ambient-lift.flac",
  "assets/ambient-machine.flac",
  "assets/ambient-medical.flac",
  "assets/ambient-power.flac",
  "assets/ambient-shelter.flac",
  "assets/ambient-water.flac",
  "assets/combat-lose.wav",
  "assets/combat-start.wav",
  "assets/combat-win.wav",
  "assets/enemy-attack-1.wav",
  "assets/enemy-attack-2.wav",
  "assets/enemy-hit-1.wav",
  "assets/enemy-hit-2.wav",
  "assets/equipment-equip.wav",
  "assets/equipment-remove.wav",
  "assets/equipment-transfer.wav",
  "assets/fire-suppress-1.wav",
  "assets/fire-suppress-2.wav",
  "assets/lift-arrive.wav",
  "assets/lift-close.wav",
  "assets/lift-open.wav",
  "assets/lift-start.wav",
  "assets/music-combat.flac",
  "assets/music-daily.flac",
  "assets/music-explore.flac",
  "assets/music-quiet.flac",
  "assets/mutant-call-1.wav",
  "assets/mutant-call-2.wav",
  "assets/mutant-call-3.wav",
  "assets/resident-adult.wav",
  "assets/resident-attack-1.wav",
  "assets/resident-attack-2.wav",
  "assets/resident-attack-3.wav",
  "assets/resident-birth.wav",
  "assets/resident-death.wav",
  "assets/resident-heal.wav",
  "assets/resident-hit-1.wav",
  "assets/resident-hit-2.wav",
  "assets/resident-recruit.wav",
  "assets/resident-revive.wav",
  "assets/resident-step-1.wav",
  "assets/resident-step-2.wav",
  "assets/resident-step-3.wav",
  "assets/room-build.wav",
  "assets/room-collect.wav",
  "assets/room-fire-end.wav",
  "assets/room-fire-start.wav",
  "assets/room-remove.wav",
  "assets/room-upgrade.wav",
  "assets/training-complete.wav",
  "assets/training-rep-1.wav",
  "assets/training-rep-2.wav",
  "assets/ui-cancel.wav",
  "assets/ui-click.wav",
  "assets/ui-confirm.wav",
  "assets/ui-fail.wav",
  "assets/voucher-gain.wav",
  "assets/voucher-spend.wav",
  "assets/weapon-blade-1.wav",
  "assets/weapon-blade-2.wav",
  "assets/weapon-blade-3.wav",
  "assets/weapon-heavy-1.wav",
  "assets/weapon-heavy-2.wav",
  "assets/weapon-heavy-3.wav",
  "assets/weapon-maul-1.wav",
  "assets/weapon-maul-2.wav",
  "assets/weapon-maul-3.wav",
  "assets/weapon-pistol-1.wav",
  "assets/weapon-pistol-2.wav",
  "assets/weapon-pistol-3.wav",
  "assets/weapon-rifle-1.wav",
  "assets/weapon-rifle-2.wav",
  "assets/weapon-rifle-3.wav",
  "assets/weapon-staff-1.wav",
  "assets/weapon-staff-2.wav",
  "assets/weapon-staff-3.wav",
  "catalog.json",
  "demo.html",
  "demo.js",
  "index.html",
  "lab.js",
  "lab.webmanifest",
  "runtime/manager.js",
  "shared.js",
  "style.css"
]
const prefix='ridgepost-audio:'+self.registration.scope+':'
const cacheName=prefix+revision
const urls=new Set(files.map(path=>new URL(path,self.registration.scope).href))
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName)
  await cache.addAll([...urls])
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const req=event.request
  const url=req.url===self.registration.scope?new URL('index.html',self.registration.scope).href:req.url
  if(req.method==='GET'&&urls.has(url))event.respondWith((async()=>{
    const cache=await caches.open(cacheName)
    return await cache.match(url)||fetch(req)
  })())
})
