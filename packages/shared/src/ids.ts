/**
 * Row ids are minted on the phone, so a fill can be saved with no signal and
 * still be the same row when it reaches the server, however many times it is
 * sent. They start with the time, so rows sort by age in an index.
 */
const ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz'

type RandomFill = (bytes: Uint8Array<ArrayBuffer>) => unknown

let fill: RandomFill = (bytes) =>
  (globalThis as unknown as { crypto: { getRandomValues: RandomFill } }).crypto.getRandomValues(
    bytes,
  )

/** React Native has no `crypto` global. The app passes expo-crypto's in at startup. */
export function setRandomSource(source: RandomFill): void {
  fill = source
}

export function newId(now = Date.now()): string {
  let time = ''
  let rest = now
  for (let i = 0; i < 9; i += 1) {
    time = ALPHABET[rest % 32] + time
    rest = Math.floor(rest / 32)
  }
  const bytes = new Uint8Array(13)
  fill(bytes)
  let random = ''
  for (const byte of bytes) random += ALPHABET[byte % 32]
  return time + random
}

export function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-hjkmnp-tv-z]{22}$/.test(value)
}
