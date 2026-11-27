export class SaveCorruptionError extends Error {
  override name = 'SaveCorruptionError'
}

export class SaveVersionError extends Error {
  override name = 'SaveVersionError'
}

export function invalid(field: string): never {
  throw new SaveCorruptionError(`存档校验失败（${field}）`)
}

export function object(value: unknown, field: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(field)
  return value as Record<string, unknown>
}

export function number(value: unknown, field: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) invalid(field)
  return value
}

export function integer(value: unknown, field: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const result = number(value, field, min, max)
  if (!Number.isSafeInteger(result)) invalid(field)
  return result
}

export function string(value: unknown, field: string, max = 120): string {
  if (typeof value !== 'string' || !value.length || value.length > max) invalid(field)
  return value
}

export function id(value: unknown): string {
  const result = string(value, '编号', 48)
  if (!/^[a-zA-Z0-9_-]+$/.test(result)) invalid('编号')
  return result
}

export function list<T>(value: unknown, field: string, max: number, parse: (entry: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length > max) invalid(field)
  return value.map(parse)
}

export function record<K extends string>(
  value: unknown,
  keys: K[],
  read: (value: unknown, key: K) => number
): Record<K, number> {
  const source = object(value, '数值表')
  return Object.fromEntries(keys.map((key) => [key, read(source[key], key)])) as Record<K, number>
}
