import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { chromium, webkit } from 'playwright'
export const dest = new URL('../results/', import.meta.url)
export async function launch(engine) {
  const type = { chromium, webkit }[engine]
  const server = await type.launchServer({
    executablePath: engine === 'webkit' ? process.env.WEBKIT_BINARY : undefined,
  })
  return { server, browser: await type.connect(server.wsEndpoint()), pid: server.process().pid }
}
export async function memory(pid) {
  const tree = execFileSync('ps', ['-eo', 'pid=,ppid='], { encoding: 'utf8' })
    .trim()
    .split('\n')
    .map((s) => s.trim().split(/\s+/).map(Number))
  const owned = new Set([pid])
  for (const parent of owned) for (const [child, pp] of tree) if (pp === parent) owned.add(child)
  let kb = 0,
    count = 0
  for (const p of owned) {
    try {
      const t = await readFile('/proc/' + p + '/smaps_rollup', 'utf8')
      kb += +t.match(/^Pss:\s+(\d+)/m)[1]
      count++
    } catch {}
  }
  return count ? Math.round(kb / 1024) : null
}
export function summary(raw) {
  const v = raw.slice().sort((a, b) => a - b)
  const pct = (q) => v[Math.ceil(q * v.length) - 1]
  return {
    n: v.length,
    p50: pct(0.5),
    p95: pct(0.95),
    p99: pct(0.99),
    max: v.at(-1),
    long: [33, 50, 100].map((x) => v.filter((y) => y > x).length / v.length),
  }
}
