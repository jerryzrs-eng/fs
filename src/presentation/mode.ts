export type PresentationMode = 'classic' | 'v2'
export type PresentationFeature = 'actors' | 'scene' | 'art' | 'audio' | 'effects'

const options = new URLSearchParams(typeof location === 'undefined' ? '' : location.search)
const disabled = new Set((options.get('disablePresentation') ?? '').split(','))
const preference = 'ridgepost.presentation'
const changes = new EventTarget()

function initialMode(): PresentationMode {
  const requested = options.get('presentation')
  if (requested === 'classic' || requested === 'v2') return requested
  try {
    if (localStorage.getItem(preference) === 'v2') return 'v2'
  } catch { /* Storage is optional for a local preference. */ }
  return 'classic'
}

let mode = initialMode()
export const presentationMode = () => mode
export const isV2 = () => mode === 'v2'
export const featureEnabled = (feature: PresentationFeature) =>
  !disabled.has(feature) && (feature === 'audio' || isV2())

export function setPresentationMode(next: PresentationMode) {
  if (mode === next) return
  mode = next
  try { localStorage.setItem(preference, next) } catch { /* Session-only selection. */ }
  // An explicit URL selects the initial presentation on reload. Keep it in sync with Settings.
  if (options.has('presentation')) {
    try {
      const url = new URL(location.href)
      url.searchParams.set('presentation', next)
      history.replaceState(history.state, '', url)
    } catch { /* Switching works even in a restricted embed. */ }
  }
  changes.dispatchEvent(new Event('change'))
}

export function onPresentationChange(listener: () => void) {
  changes.addEventListener('change', listener)
  return () => changes.removeEventListener('change', listener)
}
