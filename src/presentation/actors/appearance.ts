import type { ItemKind } from '../../core/types'
import type { AnimClipName } from '../../scenes/chamber'

export interface EquipmentLook {
  skin: number
  outfit?: ItemKind
  weapon?: ItemKind
}

export const weaponLooks = {
  signalPistol: { plate: 'wp-switchback', action: 'pistol', support: null },
  arcCarbine: { plate: 'wp-coil-vine', action: 'rifle', support: [40, 13] },
  beaconCaster: { plate: 'wp-drum-caster', action: 'heavy', support: [39, 16] },
} as const
export function heldWeapon(kind: ItemKind | undefined) {
  return kind && Object.hasOwn(weaponLooks, kind) ? weaponLooks[kind as keyof typeof weaponLooks] : undefined
}

export function actorAction(clip: AnimClipName, ride: boolean, medical: boolean, weapon?: ItemKind) {
  if (clip.startsWith('preg-') || clip.startsWith('child-') || clip === 'pair') return null
  if (ride) return 'lift'
  switch (clip) {
    case 'work': return medical ? 'medical' : 'power'
    case 'work-diner': return 'diner'
    case 'work-water': return 'water'
    case 'aim': return heldWeapon(weapon)?.action ?? 'unarmed'
    case 'strike': return 'unarmed'
    case 'down': return 'death'
    case 'firefight': return 'fire'
    default: return clip
  }
}
