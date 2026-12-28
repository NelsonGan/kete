export const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const
export type Key = (typeof KEYS)[number]

/**
 * What a number typed so far becomes after one more key.
 *
 * Text and not a number, because "4." and "4.0" are places on the way to 4.05.
 * `fresh` replaces what was there, so the first digit starts again instead of
 * being added to a suggestion.
 */
export function press(
  text: string,
  key: Key,
  options: { decimals: number; maxDigits: number; fresh?: boolean },
): string {
  if (key === 'back') return options.fresh ? '' : text.slice(0, -1)
  const current = options.fresh ? '' : text
  if (key === '.') {
    if (options.decimals === 0 || current.includes('.')) return current
    return `${current || '0'}.`
  }
  const [whole = '', fraction] = current.split('.')
  if (fraction !== undefined) {
    return fraction.length >= options.decimals ? current : current + key
  }
  if (whole === '0') return key
  return whole.length >= options.maxDigits ? current : current + key
}
