import type { Bus } from './manager'

export type Channel = Bus | 'master'
export const labels: Record<Channel, string> = {
  master: '主音量', BGM: '背景音乐', Ambient: '环境音', SFX: '战斗及动作音效', UI: '界面音效',
}
const defaults = { master: .8, BGM: .55, Ambient: .55, SFX: .8, UI: .72, muted: false }
const key = 'ridgepost.audio.v2'
export const preferences = { ...defaults }
export const isChannel = (name: unknown): name is Channel =>
  typeof name === 'string' && Object.hasOwn(labels, name)
try {
  const saved = JSON.parse(localStorage.getItem(key) || '{}')
  for (const name of Object.keys(labels)) {
    if (isChannel(name) && Number.isFinite(saved[name])) preferences[name] = Math.max(0, Math.min(1, saved[name]))
  }
  preferences.muted = saved.muted === true
} catch { /* Storage is optional. */ }

export function saveAudioPreferences() {
  try { localStorage.setItem(key, JSON.stringify(preferences)) } catch { /* Session settings still apply. */ }
}

export function audioSettingsMarkup() {
  const sliders = Object.entries(labels).map(([key, label]) => {
    const level = Math.round(preferences[key as Channel] * 100)
    return `<label class="fp-row">${label}<input aria-label="${label}" data-audio-channel="${key}" type="range" min="0" max="100" value="${level}"></label>`
  })
  return sliders.join('') + `<label class="fp-row">静音<input data-audio-mute type="checkbox"${preferences.muted ? ' checked' : ''}></label>`
}
