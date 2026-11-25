// TypeScript's DOM declarations include orientation events but omit the optional lock method.
type LockableOrientation = ScreenOrientation & { lock?: (mode: 'landscape') => Promise<void> }

export function setupLandscape() {
  const app = document.querySelector<HTMLElement>('#app')!
  const prompt = document.querySelector<HTMLElement>('#portrait')!
  const retry = document.querySelector<HTMLButtonElement>('#landscape-retry')!
  const orientation = screen.orientation as LockableOrientation | undefined
  const touch = matchMedia('(pointer: coarse)')
  const portrait = matchMedia('(orientation: portrait)')
  let priorFocus: HTMLElement | null = null
  let requesting = false
  let needsGesture = false

  function update() {
    // A physical screen can be landscape while the playable window is portrait (e.g. split view).
    const narrow = window.innerWidth === window.innerHeight && orientation?.type
      ? orientation.type.startsWith('portrait')
      : portrait.matches
    const blocked = touch.matches && narrow
    retry.hidden = !needsGesture
    retry.textContent = document.fullscreenEnabled && !document.fullscreenElement ? '全屏进入横屏' : '启用横屏'
    if (app.inert === blocked) return
    if (blocked) {
      priorFocus = app.contains(document.activeElement) ? document.activeElement as HTMLElement : null
      prompt.hidden = false
      app.inert = true
      prompt.focus({ preventScroll: true })
    } else {
      app.inert = false
      prompt.hidden = true
      if (priorFocus?.isConnected) priorFocus.focus({ preventScroll: true })
      priorFocus = null
    }
  }

  async function lock(fromButton = false) {
    if (!touch.matches || !orientation?.lock || document.hidden || requesting) return
    requesting = true
    retry.disabled = true
    let enteredFullscreen = false
    try {
      if (fromButton && document.fullscreenEnabled && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen()
        enteredFullscreen = true
      }
      await orientation.lock('landscape')
      needsGesture = false
    } catch (error) {
      // Some browsers require fullscreen or transient activation. Safari can omit locking entirely.
      needsGesture = error instanceof DOMException &&
        (error.name === 'SecurityError' || error.name === 'NotAllowedError')
      if (enteredFullscreen && document.fullscreenElement) await document.exitFullscreen().catch(() => {})
    } finally {
      requesting = false
      retry.disabled = false
      update()
    }
  }

  const resume = () => {
    update()
    if (!document.hidden) void lock()
  }
  retry.addEventListener('click', () => void lock(true))
  prompt.addEventListener('keydown', (event) => event.stopPropagation())
  touch.addEventListener('change', resume)
  portrait.addEventListener('change', update)
  orientation?.addEventListener('change', update)
  window.addEventListener('orientationchange', update)
  window.addEventListener('resize', update)
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) update()
    else resume()
  })
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('pageshow', (event) => { if (event.persisted) resume() })
  resume()
}
