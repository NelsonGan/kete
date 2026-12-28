import type { Env } from './env.ts'

/**
 * AES-GCM for the few secrets kept in D1. The key comes from BETTER_AUTH_SECRET
 * and a purpose, so one kind of sealed value can never be opened as another.
 */
type Purpose = 'apple-refresh-token' | 'invite-code'

async function key(env: Env, purpose: Purpose): Promise<CryptoKey> {
  const material = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${env.BETTER_AUTH_SECRET}:${purpose}`),
  )
  return crypto.subtle.importKey('raw', material, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

export async function seal(env: Env, purpose: Purpose, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await key(env, purpose),
    new TextEncoder().encode(text),
  )
  return `${toBase64(iv)}.${toBase64(new Uint8Array(sealed))}`
}

/** Null when it was sealed with another key, which is what rotating the secret does. */
export async function unseal(env: Env, purpose: Purpose, stored: string): Promise<string | null> {
  const [iv, sealed] = stored.split('.')
  if (!iv || !sealed) return null
  try {
    const opened = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(iv) },
      await key(env, purpose),
      fromBase64(sealed),
    )
    return new TextDecoder().decode(opened)
  } catch {
    return null
  }
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Compares secrets without telling the caller how much of one matched. */
export async function sameSecret(a: string, b: string): Promise<boolean> {
  return (await sha256Hex(a)) === (await sha256Hex(b))
}
