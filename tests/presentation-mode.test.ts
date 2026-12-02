import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

it('starts in Classic with missing or unavailable preference storage', async () => {
  vi.stubGlobal('localStorage', {getItem() { throw Error('unavailable') }})
  const mode = await import('../src/presentation/mode')
  expect(mode.presentationMode()).toBe('classic')
  expect(mode.featureEnabled('audio')).toBe(true)
  mode.setPresentationMode('v2')
  expect(mode.isV2()).toBe(true)
})

it('uses the requested initial mode and disables individual adapters', async () => {
  const location = new URL('https://localhost/fs/?presentation=v2&disablePresentation=actors,scene')
  vi.stubGlobal('location', location)
  const storage = {getItem: ()=>'classic', setItem:vi.fn()}
  vi.stubGlobal('localStorage', storage)
  const replaceState = vi.fn()
  vi.stubGlobal('history', {replaceState})
  const { featureEnabled, setPresentationMode, onPresentationChange } = await import('../src/presentation/mode')
  const notify = vi.fn()
  const off = onPresentationChange(notify)
  expect(featureEnabled('actors')).toBe(false)
  expect(featureEnabled('scene')).toBe(false)
  expect(featureEnabled('audio')).toBe(true)
  setPresentationMode('v2')
  setPresentationMode('classic')
  expect(notify).toHaveBeenCalledTimes(1)
  expect(replaceState.mock.calls[0][2].searchParams.get('presentation')).toBe('classic')
  expect(storage.setItem).toHaveBeenCalledWith('ridgepost.presentation','classic')
  off()
  setPresentationMode('v2')
  expect(notify).toHaveBeenCalledTimes(1)
})

it('samples current owners without retaining replaced scene callbacks', async () => {
  const { registerResources, presentationDiagnostics } = await import('../src/presentation/resources')
  const first = registerResources('scene',()=>({chunks:5}))
  const current = registerResources('scene',()=>({chunks:2}))
  first()
  const snapshot = presentationDiagnostics()
  snapshot.resources.scene!.chunks = 99
  expect(presentationDiagnostics().resources.scene!.chunks).toBe(2)
  current()
  expect(presentationDiagnostics().resources).toEqual({})
})
