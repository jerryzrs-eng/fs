// Run from the repository root. stdout is a validated JSON import.
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'

const name = process.argv[2]
if (!['starter-v1', 'incident-v1', 'legacy-v0'].includes(name)) {
  throw new Error('Choose starter-v1, incident-v1 or legacy-v0')
}
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' })
try {
  const { decodeSave, encodeSave } = await vite.ssrLoadModule('/src/storage/codec.ts')
  const state = decodeSave(await readFile(new URL('./saves/' + name + '.json', import.meta.url), 'utf8'))
  const delta = Date.now() - state.lastTick
  state.started += delta
  state.lastTick += delta
  if (state.recruitedAt !== 0) state.recruitedAt += delta
  for (const entry of state.log) entry.time += delta
  process.stdout.write(encodeSave(state) + '\n')
} finally {
  await vite.close()
}
