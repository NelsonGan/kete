/**
 * Malaysian number plates.
 *
 * Letters, a gap, digits, and sometimes a trailing letter: `VJY 4827`,
 * `W 1234 A`, `KV 12 B` in Langkawi, `QAA 1234 B` in Sarawak. Special series
 * spell a word (`PUTRAJAYA 1`, `MALAYSIA 2020`), so nothing here refuses a
 * plate. It only tidies one the way it is painted.
 */
export const PLATE_MAX = 14

export function formatPlate(input: string): string {
  const compact = input.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const parts = compact.match(/^([A-Z]*)(\d*)([A-Z]*)(.*)$/)
  if (!parts) return compact.slice(0, PLATE_MAX)
  return [parts[1], parts[2], parts[3], parts[4]].filter(Boolean).join(' ').slice(0, PLATE_MAX)
}

/** The same plate typed two ways is the same vehicle. */
export function plateKey(plate: string): string {
  return plate.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function isPlausiblePlate(plate: string): boolean {
  const key = plateKey(plate)
  return key.length >= 2 && /[A-Z]/.test(key) && /\d/.test(key)
}

/** A plate's first letter says where it was registered, which sets the road tax table. */
export function regionOfPlate(plate: string): 'peninsular' | 'sabah' | 'sarawak' | null {
  const key = plateKey(plate)
  if (!/^[A-Z]+\d/.test(key)) return null
  if (key.startsWith('S')) return 'sabah'
  if (key.startsWith('Q')) return 'sarawak'
  return 'peninsular'
}
