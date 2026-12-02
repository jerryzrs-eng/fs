import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const { gameVersion } = JSON.parse(readFileSync('package.json', 'utf8'))

// git archive expands this marker through .gitattributes, including outside a checkout.
const archivedRevision = '$Format:%H$'
const revision = /^[a-f0-9]{40}$/.test(archivedRevision)
  ? archivedRevision
  : execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()

export function buildInfo(mode: string) {
  return {
    'import.meta.env.GAME_VERSION': JSON.stringify(gameVersion),
    'import.meta.env.BUILD_SHA': JSON.stringify(revision.slice(0, 7)),
    'import.meta.env.BUILD_KIND': JSON.stringify(
      mode === 'test-console' ? 'QA' : 'Production',
    ),
  }
}
