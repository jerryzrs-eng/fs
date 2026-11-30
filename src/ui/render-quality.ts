// Device preference shared by the settings panel and the renderer, outside the save.
export const qualityLabels = { economy: '省电', balanced: '均衡', high: '高清' } as const
export type RenderQuality = keyof typeof qualityLabels
const targetDpr = { economy: 1, balanced: 2, high: 3 }
const storageKey = 'ridgepost.quality'

export function isRenderQuality(value: unknown): value is RenderQuality {
  return value === 'economy' || value === 'balanced' || value === 'high'
}

function readQuality(): RenderQuality {
  try {
    const saved = localStorage.getItem(storageKey)
    if (isRenderQuality(saved)) return saved
  } catch {
    // Preference storage may be unavailable.
  }
  return 'balanced'
}

export let renderQuality = readQuality()
export const qualityChanges = new EventTarget()

export function effectiveDpr(mode: RenderQuality, deviceDpr: number) {
  return Math.min(targetDpr[mode], deviceDpr > 0 ? deviceDpr : 1)
}

export function setRenderQuality(mode: RenderQuality) {
  if (renderQuality === mode) return
  renderQuality = mode
  try {
    localStorage.setItem(storageKey, mode)
  } catch {
    // Apply the selection for the lifetime of this page.
  }
  qualityChanges.dispatchEvent(new Event('change'))
}
