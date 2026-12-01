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
  return {
    mode: presentationMode(),
    features: Object.fromEntries((['actors', 'scene', 'audio', 'art'] as const).map(k => [k, featureEnabled(k)])),
    resources,
  }
}
