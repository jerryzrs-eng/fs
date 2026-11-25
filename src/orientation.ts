// Some mobile browsers only expose orientation events, or deny lock() in tabs.
type MobileOrientation = ScreenOrientation & { lock?: (mode: 'landscape') => Promise<void> }

export function setupLandscape() {
  const touch = matchMedia('(pointer: coarse)')
  const portrait = matchMedia('(orientation: portrait)')
  const orientation = screen.orientation as MobileOrientation | undefined
  function update() {
    document.documentElement.toggleAttribute('data-rotated', touch.matches && portrait.matches)
  }
  function resume() {
    update()
    if (touch.matches && !document.hidden) void orientation?.lock?.('landscape').catch(() => {})
  }
  portrait.addEventListener('change', update)
  touch.addEventListener('change', resume)
  orientation?.addEventListener('change', update)
  window.addEventListener('resize', update)
  window.addEventListener('orientationchange', update)
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('pageshow', event => { if (event.persisted) resume() })
  resume()
}
