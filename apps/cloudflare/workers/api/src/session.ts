import type { Env } from './env.ts'
import { HttpError } from './http.ts'

/**
 * Who is asking, checked in the same D1 round trip as the route's own reads.
 *
 * Better Auth handles signing in and out. Every other request only needs the
 * session looked up, and doing that here instead of through Better Auth saves a
 * trip to the database on each one. Adapted from Money2Time's cloud-sync Worker.
 */
export const SESSION_SECONDS = 60 * 60 * 24 * 365
export const SESSION_REFRESH_SECONDS = 60 * 60 * 24 * 7

export interface User {
  id: string
  email: string
  name: string
}

interface SessionRow {
  session_id: string
  expires_at: string | number
  id: string
  email: string
  name: string | null
}

const MAX_TOKEN = 256
const encoder = new TextEncoder()
let hmac: { secret: string; key: Promise<CryptoKey> } | null = null

function hmacKey(secret: string): Promise<CryptoKey> {
  if (hmac?.secret !== secret) {
    hmac = {
      secret,
      key: crypto.subtle.importKey(
        'raw',
        encoder.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['verify'],
      ),
    }
  }
  return hmac.key
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    return bytes
  } catch {
    return null
  }
}

/** The session token: raw, or `<token>.<signature>` as Better Auth's bearer plugin signs it. */
export async function bearerToken(request: Request, secret: string): Promise<string | null> {
  const [scheme, value] = (request.headers.get('authorization') ?? '').split(' ')
  if (scheme?.toLowerCase() !== 'bearer' || !value || value.length > MAX_TOKEN) return null
  let raw = value
  if (raw.includes('%')) {
    try {
      raw = decodeURIComponent(raw)
    } catch {
      return null
    }
  }
  const dot = raw.lastIndexOf('.')
  if (dot === -1) return raw
  const token = raw.slice(0, dot)
  const signature = fromBase64(raw.slice(dot + 1))
  if (!token || !signature) return null
  const valid = await crypto.subtle.verify(
    'HMAC',
    await hmacKey(secret),
    signature,
    encoder.encode(token),
  )
  return valid ? token : null
}

const SESSION_SQL = `
  SELECT s."id" AS session_id, s."expiresAt" AS expires_at,
         u."id" AS id, u."email" AS email, u."name" AS name
  FROM "session" s JOIN "user" u ON u."id" = s."userId"
  WHERE s."token" = ?1 LIMIT 1`

/** The signed-in user's id as SQL, for statements sent along with the session check. */
export const SESSION_USER = '(SELECT "userId" FROM "session" WHERE "token" = ?1 LIMIT 1)'

const toMs = (value: string | number) => (typeof value === 'number' ? value : Date.parse(value))

/**
 * The user, plus the results of `reads`, which run in the same trip bound to the
 * token as `?1`. Reads only: they run before anybody has checked the expiry.
 */
export async function authenticate(
  request: Request,
  env: Env,
  ctx: Pick<ExecutionContext, 'waitUntil'>,
  reads: (token: string) => D1PreparedStatement[] = () => [],
): Promise<{ user: User; results: D1Result<Record<string, unknown>>[] }> {
  const token = await bearerToken(request, env.BETTER_AUTH_SECRET)
  if (!token) throw new HttpError(401, 'unauthorized')
  const [session, ...results] = await env.DB.batch<Record<string, unknown>>([
    env.DB.prepare(SESSION_SQL).bind(token),
    ...reads(token),
  ])
  const row = session?.results[0] as unknown as SessionRow | undefined
  const now = Date.now()
  const expires = row ? toMs(row.expires_at) : 0
  if (!row || !(expires > now)) throw new HttpError(401, 'unauthorized')

  // Used within the window, a session is extended, so a phone stays signed in.
  if (expires - now < (SESSION_SECONDS - SESSION_REFRESH_SECONDS) * 1000) {
    ctx.waitUntil(
      env.DB.prepare('UPDATE "session" SET "expiresAt" = ?1, "updatedAt" = ?2 WHERE "id" = ?3')
        .bind(
          new Date(now + SESSION_SECONDS * 1000).toISOString(),
          new Date(now).toISOString(),
          row.session_id,
        )
        .run()
        .catch(() => undefined),
    )
  }
  return { user: { id: row.id, email: row.email, name: row.name ?? '' }, results }
}
