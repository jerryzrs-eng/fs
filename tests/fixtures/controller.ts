import { vi } from 'vitest'
import type { Action, Controller, State } from '../../src/core/types'
import { perform } from '../../src/systems/game'

// In-memory panel harness. The caller controls time through its input snapshot.
export function createMockController(initial: State) {
  let state = structuredClone(initial)
  return {
    state: () => state,
    act: vi.fn(async (action: Action) => {
      const next = structuredClone(state)
      const result = perform(next, action)
      if (result.ok) state = next
      return result
    }),
    open: vi.fn<Controller['open']>(),
    close: vi.fn<Controller['close']>(),
    place: vi.fn<Controller['place']>(),
    zoom: vi.fn<Controller['zoom']>(),
    home: vi.fn<Controller['home']>(),
    focus: vi.fn<Controller['focus']>(),
    toast: vi.fn<Controller['toast']>(),
    save: vi.fn<Controller['save']>().mockResolvedValue(undefined),
    exportSave: vi.fn<Controller['exportSave']>(),
    importSave: vi.fn<Controller['importSave']>().mockResolvedValue(undefined),
    restart: vi.fn<Controller['restart']>().mockResolvedValue(undefined),
  } satisfies Controller
}
