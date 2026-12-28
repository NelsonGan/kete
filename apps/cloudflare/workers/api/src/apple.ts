import { decodeJwt, importPKCS8, SignJWT } from 'jose'
import type { Env } from './env.ts'
import { seal, unseal } from './seal.ts'

/**
 * Apple requires an app that offers Sign in with Apple to revoke its tokens when
 * the account is deleted. The app sends the one-time authorization code after
 * signing in; it is traded here for a refresh token, sealed, and revoked later.
 */
const APPLE = 'https://appleid.apple.com'

export const canRevokeApple = (env: Env) =>
  Boolean(env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY)

async function post(env: Env, path: string, fields: Record<string, string>): Promise<Response> {
  const key = await importPKCS8(env.APPLE_PRIVATE_KEY ?? '', 'ES256')
  const now = Math.floor(Date.now() / 1000)
  const secret = await new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: env.APPLE_KEY_ID ?? '' })
    .setIssuer(env.APPLE_TEAM_ID ?? '')
    .setIssuedAt(now)
    .setExpirationTime(now + 300)
    .setAudience(APPLE)
    .setSubject(env.APPLE_APP_BUNDLE_IDENTIFIER)
    .sign(key)
  return fetch(`${APPLE}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.APPLE_APP_BUNDLE_IDENTIFIER,
      client_secret: secret,
      ...fields,
    }),
  })
}

export async function keepAppleToken(env: Env, userId: string, code: string): Promise<boolean> {
  if (!canRevokeApple(env)) return false
  const account = await env.DB.prepare(
    `SELECT "accountId" AS sub FROM "account" WHERE "userId" = ?1 AND "providerId" = 'apple'`,
  )
    .bind(userId)
    .first<{ sub: string }>()
  if (!account) return false
  const response = await post(env, '/auth/token', { code, grant_type: 'authorization_code' })
  if (!response.ok) return false
  const body = (await response.json()) as { refresh_token?: string; id_token?: string }
  if (!body.refresh_token || !body.id_token) return false
  // Straight from Apple over TLS, so only the subject is left to check.
  if (decodeJwt(body.id_token).sub !== account.sub) return false
  await env.DB.prepare(
    `INSERT INTO apple_token (user_id, refresh_token) VALUES (?1, ?2)
     ON CONFLICT (user_id) DO UPDATE SET refresh_token = excluded.refresh_token`,
  )
    .bind(userId, await seal(env, 'apple-refresh-token', body.refresh_token))
    .run()
  return true
}

/** Never throws: a hiccup at Apple must not stop somebody deleting their account. */
export async function revokeAppleToken(env: Env, userId: string): Promise<void> {
  if (!canRevokeApple(env)) return
  try {
    const row = await env.DB.prepare('SELECT refresh_token FROM apple_token WHERE user_id = ?1')
      .bind(userId)
      .first<{ refresh_token: string }>()
    const token = row ? await unseal(env, 'apple-refresh-token', row.refresh_token) : null
    if (!token) return
    const response = await post(env, '/auth/revoke', { token, token_type_hint: 'refresh_token' })
    if (!response.ok) console.error('[kete-api] apple revoke failed', response.status)
  } catch (error) {
    console.error('[kete-api] apple revoke error', error instanceof Error ? error.message : error)
  }
}
