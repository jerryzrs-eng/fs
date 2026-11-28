import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

const dist = new URL(process.argv[2] === 'qa' ? '../dist-test-console/' : '../dist/', import.meta.url)
async function walk(dir = '') {
  const out = []
  for (const entry of await readdir(new URL(dir, dist), { withFileTypes: true })) {
    const name = join(dir, entry.name).replaceAll('\\', '/')
    if (entry.isDirectory()) out.push(...(await walk(name + '/')))
    else if (name !== 'sw.js') out.push(name)
  }
  return out.sort()
}
const files = await walk()
const hash = createHash('sha256')
for (const file of files) hash.update(file).update(await readFile(new URL(file, dist)))
const version = hash.digest('hex').slice(0, 16)
// Scope-specific cache names allow several installations at one origin.
const worker = `
const prefix = 'ridgepost:'+self.registration.scope+':';
const cacheName = prefix+'${version}';
const urls = ${JSON.stringify(files)}.map(f=>new URL(f,self.registration.scope).href);
const included = new Set(urls);
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})))));
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys()) if(name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET') return;
  const url = new URL(event.request.url);
  if(!url.href.startsWith(self.registration.scope)) return;
  const key = event.request.mode==='navigate' ? new URL('index.html',self.registration.scope).href : url.href;
  if(included.has(key)) event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(key)) ?? fetch(event.request)));
});
`
await writeFile(new URL('sw.js', dist), worker)
console.log('Offline package:', files.length, 'local files ·', version)
