import { budget } from './budget'
import { featureEnabled, presentationMode } from './mode'

type ResourceStats = Record<string, number | boolean | string>
const owners = new Map<string, () => ResourceStats>()

/** Pull-only diagnostics. Unregistering an old scene must preserve its replacement. */
export function registerResources(owner: string, read: () => ResourceStats) {
  owners.set(owner, read)
  return () => { if (owners.get(owner) === read) owners.delete(owner) }
}

export function presentationDiagnostics() {
  const resources: Record<string, ResourceStats> = {}
  for (const [name, read] of owners) resources[name] = { ...read() }
  const bytes = (owner: string, field: string) => {
    const value = resources[owner]?.[field]
    return typeof value === 'number' ? value : 0
  }
  // Each surface appears in exactly one category. Backing-store and compositor copies are opaque.
  const sharedAudioBytes = bytes('audio', 'decodedBytes')
  const candidateCacheBytes = bytes('actors', 'cacheBytes')
    + bytes('scene', 'chunkBytes') + bytes('art', 'decodedBytes')
  const viewportBytes = bytes('scene', 'viewportBytes') + bytes('scene', 'canvasBytes')
  const sourceBytes = bytes('scene', 'sourceTextureBytes') + bytes('actors', 'sourceBytes') + bytes('actors', 'scratchBytes')
  return {
    budget: { ...budget },
    memoryEstimate: {
      candidateCacheBytes, cacheCapBytes: budget.actorStripBytes + budget.sceneChunkBytes + budget.environmentBytes,
      sharedAudioBytes, audioCapBytes: budget.audioBytes,
      audioReservationBytes: bytes('audio', 'reservedBytes'), viewportBytes, sourceBytes,
      trackedBytes: candidateCacheBytes + sharedAudioBytes + viewportBytes + sourceBytes,
    },
    mode: presentationMode(),
    features: Object.fromEntries((['actors', 'scene', 'audio', 'art', 'effects'] as const).map(k => [k, featureEnabled(k)])),
    resources,
  }
}
