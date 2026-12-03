// Only this boundary accepts exchange files. Always verify the canonical
// payload of the original schema before migrating any of its fields.
import type { State } from '../core/types'
import { SaveVersionError, invalid, object } from './fields'
import { migrateV1, normalizeV0, readV1, readV2 } from './snapshot'
import { migrateV2, readV3 } from './population-snapshot'
import { migrateV3, migrateV4, readV4 } from './equipment-snapshot'
import { readV5 } from './survival-snapshot'
import { migrateV5, readV6 } from './defense-snapshot'
import { migrateV6, readV7 } from './exploration-snapshot'

export { SaveCorruptionError, SaveVersionError } from './fields'
export const MAX_SAVE_BYTES = 4 * 1024 * 1024
const FORMAT = 'ridgepost.shelter'
const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, i) => {
  let n = i
  for (let bit = 0; bit < 8; bit++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1
  return n >>> 0
})

function checksum(value: unknown): string {
  let crc = 0xffffffff
  for (const byte of new TextEncoder().encode(JSON.stringify(value))) {
    crc = CRC_TABLE[(crc ^ byte) & 255] ^ (crc >>> 8)
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0')
}

export function encodeSave(state: State): string {
  const payload = readV7(state)
  return JSON.stringify({ format: FORMAT, schema: 7, checksum: checksum(payload), state: payload })
}

export function decodeSave(json: string): State {
  if (typeof json !== 'string' || !json.length || json.length > MAX_SAVE_BYTES ||
      new TextEncoder().encode(json).byteLength > MAX_SAVE_BYTES) invalid('文件大小')
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    invalid('JSON 格式')
  }
  const wrapper = object(parsed, '文件头')
  if (wrapper.version === 0 && !('format' in wrapper)) return migrateV6(migrateV5(migrateV4(migrateV3(migrateV2(migrateV1(normalizeV0(wrapper)))))))
  if (wrapper.format !== FORMAT) invalid('文件标识')
  const verify = <T>(payload: T): T => {
    if (checksum(payload) !== wrapper.checksum) invalid('校验和')
    return payload
  }
  switch (wrapper.schema) {
    case 1: return migrateV6(migrateV5(migrateV4(migrateV3(migrateV2(migrateV1(verify(readV1(wrapper.state))))))))
    case 2: return migrateV6(migrateV5(migrateV4(migrateV3(migrateV2(verify(readV2(wrapper.state)))))))
    case 3: return migrateV6(migrateV5(migrateV4(migrateV3(verify(readV3(wrapper.state))))))
    case 4: return migrateV6(migrateV5(migrateV4(verify(readV4(wrapper.state)))))
    case 5: return migrateV6(migrateV5(verify(readV5(wrapper.state))))
    case 6: return migrateV6(verify(readV6(wrapper.state)))
    case 7: return verify(readV7(wrapper.state))
    default: throw new SaveVersionError('存档格式版本不兼容，请使用对应版本打开')
  }
}
