import type { Expedition, State } from '../core/types'
import { itemStorage } from './equipment'
import { medicalStorage } from './medical'
import { capacity } from './metrics'

export function cargoIntake(state: State, trip: Expedition) {
  const storage = itemStorage(state), medical = medicalStorage(state)
  const credits = Math.min(trip.credits, Math.max(0, Math.floor(capacity(state).credits - state.resources.credits)))
  const kits = Math.min(trip.kits, medical.capacity - medical.kits)
  const items = Math.min(trip.loot.length, storage.capacity - storage.used)
  const partial = credits < trip.credits || kits < trip.kits || items < trip.loot.length
  return { credits, kits, items, partial, blocked: partial && credits + kits + items === 0 }
}
