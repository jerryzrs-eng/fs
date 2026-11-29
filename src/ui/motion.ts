// A device preference, separate from both the production and QA shelter saves.
const storageKey = 'ridgepost.motion'
export const motionModes = { on: '开启', off: '关闭', system: '跟随系统' } as const
type MotionMode = keyof typeof motionModes

export function isMotionMode(value: unknown): value is MotionMode {
  return value === 'on' || value === 'off' || value === 'system'
}

function readMode(): MotionMode {
  try {
    const saved = localStorage.getItem(storageKey)
    if (isMotionMode(saved)) return saved
  } catch {
    // Browsers can deny preference storage.
  }
  return 'on'
}

export let motionMode = readMode()

export function setMotionMode(mode: MotionMode) {
  motionMode = mode
  try {
    localStorage.setItem(storageKey, mode)
  } catch {
    // The selection still applies for the current session.
  }
}

export function motionDisabled(systemReduced: boolean) {
  return motionMode === 'off' || (motionMode === 'system' && systemReduced)
}
