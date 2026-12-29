import { FREE, monthOf, PRO } from '@kete/shared'
import { csv, type Env } from './env.ts'
import { HttpError } from './http.ts'
import { sameSecret } from './seal.ts'
import type { User } from './session.ts'

/**
 * Kete Pro, through RevenueCat.
 *
 * The app signs RevenueCat in as the Kete user id, so a purchase belongs to an
 * account rather than a phone. RevenueCat's answer is copied into `subscription`
 * when it calls the webhook, when the app says it has just bought something, and
 * when the copy is old. Requests read the copy.
 */
const STALE_MS = 6 * 60 * 60 * 1000
/** A renewal can reach us a little after the old period ends. */
const GRACE_MS = 24 * 60 * 60 * 1000

interface SubscriptionRow {
  user_id: string
  email: string
  is_pro: number | null
  expires_at: number | null
  checked_at: number | null
}

const activeRow = (row: SubscriptionRow, now: number) =>
  row.is_pro === 1 && (row.expires_at === null || row.expires_at + GRACE_MS > now)

/** Which of these users have Pro. */
export async function proUsers(env: Env, userIds: readonly string[]): Promise<Set<string>> {
  const ids = [...new Set(userIds)]
  if (ids.length === 0) return new Set()
  const { results } = await env.DB.prepare(
    `SELECT u."id" AS user_id, u."email" AS email, s.is_pro, s.expires_at, s.checked_at
     FROM "user" u LEFT JOIN subscription s ON s.user_id = u."id"
     WHERE u."id" IN (${ids.map((_, i) => `?${i + 1}`).join(', ')})`,
  )
    .bind(...ids)
    .all<SubscriptionRow>()
  const now = Date.now()
  const gifted = csv(env.PRO_ACCOUNTS?.toLowerCase())
  return new Set(
    results
      .filter((r) => activeRow(r, now) || gifted.includes(r.email.toLowerCase()))
      .map((r) => r.user_id),
  )
}

interface RevenueCatSubscriber {
  subscriber?: {
    entitlements?: Record<
      string,
      {
        expires_date: string | null
        product_identifier: string
        grace_period_expires_date?: string | null
      }
    >
    subscriptions?: Record<
      string,
      { store?: string; period_type?: string; unsubscribe_detected_at?: string | null }
    >
  }
}

/** Asks RevenueCat about a user and keeps the answer. False when it could not be asked. */
export async function refreshSubscription(env: Env, userId: string): Promise<boolean> {
  if (!env.REVENUECAT_SECRET_KEY) return false
  const response = await fetch(
    `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`,
    {
      headers: { authorization: `Bearer ${env.REVENUECAT_SECRET_KEY}` },
      signal: AbortSignal.timeout(6_000),
    },
  )
  // An outage must not take Pro away from somebody who paid for it.
  if (!response.ok) return false
  const body = (await response.json()) as RevenueCatSubscriber
  const entitlement = body.subscriber?.entitlements?.[env.REVENUECAT_ENTITLEMENT_ID || 'pro']
  const now = Date.now()
  const ends = entitlement?.grace_period_expires_date ?? entitlement?.expires_date ?? null
  const expiresAt = ends ? Date.parse(ends) : null
  const active = Boolean(entitlement) && (expiresAt === null || expiresAt > now)
  const product = entitlement?.product_identifier ?? null
  const subscription = product ? body.subscriber?.subscriptions?.[product] : undefined
  // A lifetime purchase has no subscription behind it and no end. A gift has an end, and stops there.
  const renews =
    active &&
    expiresAt !== null &&
    Boolean(subscription) &&
    subscription?.store !== 'promotional' &&
    !subscription?.unsubscribe_detected_at
  await env.DB.prepare(
    `INSERT INTO subscription
       (user_id, is_pro, product_id, store, period_type, will_renew, expires_at, checked_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 WHERE EXISTS (SELECT 1 FROM "user" WHERE "id" = ?1)
     ON CONFLICT (user_id) DO UPDATE SET
       is_pro = excluded.is_pro, product_id = excluded.product_id, store = excluded.store,
       period_type = excluded.period_type, will_renew = excluded.will_renew,
       expires_at = excluded.expires_at, checked_at = excluded.checked_at`,
  )
    .bind(
      userId,
      active ? 1 : 0,
      product,
      subscription?.store ?? null,
      subscription?.period_type ?? null,
      renews ? 1 : 0,
      expiresAt,
      now,
    )
    .run()
  return true
}

/** Refreshes an old copy in the background, so nobody waits on RevenueCat. */
export async function refreshIfStale(
  env: Env,
  userId: string,
  ctx: Pick<ExecutionContext, 'waitUntil'>,
): Promise<void> {
  if (!env.REVENUECAT_SECRET_KEY) return
  const row = await env.DB.prepare('SELECT checked_at FROM subscription WHERE user_id = ?1')
    .bind(userId)
    .first<{ checked_at: number }>()
  if (!row || Date.now() - row.checked_at > STALE_MS) {
    ctx.waitUntil(refreshSubscription(env, userId).catch(() => false))
  }
}

/** RevenueCat's webhook. It says something changed; what changed is then asked for. */
export async function revenueCatWebhook(request: Request, env: Env): Promise<{ ok: true }> {
  const expected = env.REVENUECAT_WEBHOOK_TOKEN
  const given = request.headers.get('authorization') ?? ''
  if (!expected || !(await sameSecret(given, expected))) throw new HttpError(401, 'unauthorized')
  const body = (await request.json().catch(() => null)) as {
    event?: { app_user_id?: string; transferred_to?: string[]; transferred_from?: string[] }
  } | null
  const event = body?.event
  const users = [
    event?.app_user_id,
    ...(event?.transferred_to ?? []),
    ...(event?.transferred_from ?? []),
  ].filter((id): id is string => typeof id === 'string' && !id.startsWith('$RCAnonymousID'))
  for (const id of new Set(users)) {
    // A failure answers 500, which is what makes RevenueCat send it again.
    if (!(await refreshSubscription(env, id))) throw new HttpError(503, 'revenuecat_unavailable')
  }
  return { ok: true }
}

export interface Usage {
  used: number
  limit: number
}

/** A user has Pro's allowance when they pay, or when somebody they share a garage with does. */
export async function hasProAllowance(env: Env, userId: string): Promise<boolean> {
  const { results } = await env.DB.prepare(
    `SELECT DISTINCT g.owner_id FROM garage_member m JOIN garage g ON g.id = m.garage_id
     WHERE m.user_id = ?1`,
  )
    .bind(userId)
    .all<{ owner_id: string }>()
  return (await proUsers(env, [userId, ...results.map((r) => r.owner_id)])).size > 0
}

export async function scanUsage(env: Env, user: User): Promise<Usage> {
  const [row, pro] = await Promise.all([
    env.DB.prepare(
      `SELECT used FROM usage_counter WHERE user_id = ?1 AND metric = 'scan' AND period = ?2`,
    )
      .bind(user.id, monthOf(Date.now()))
      .first<{ used: number }>(),
    hasProAllowance(env, user.id),
  ])
  return { used: row?.used ?? 0, limit: (pro ? PRO : FREE).scansPerMonth }
}

/**
 * Takes one scan off the month's allowance before a photo is read, in one
 * statement, so a dozen sent at once cannot all see the last one free.
 */
export async function takeScan(env: Env, user: User): Promise<Usage & { period: string }> {
  const period = monthOf(Date.now())
  const { used, limit } = await scanUsage(env, user)
  const row =
    used >= limit
      ? null
      : await env.DB.prepare(
          `INSERT INTO usage_counter (user_id, metric, period, used) VALUES (?1, 'scan', ?2, 1)
           ON CONFLICT (user_id, metric, period) DO UPDATE SET used = used + 1 WHERE used < ?3
           RETURNING used`,
        )
          .bind(user.id, period, limit)
          .first<{ used: number }>()
  if (!row)
    throw new HttpError(402, 'scan_limit', { scans: { used: Math.max(used, limit), limit } })
  return { used: row.used, limit, period }
}

/** Photos a model answered about but could not read. After this many in a month, they count. */
export const FREE_MISSES = 20

/** Gives a scan back when nothing could be read. Says whether it did. */
export async function returnScan(
  env: Env,
  user: User,
  /** The month it was taken from, which may have ended since. */
  period: string,
  missed: boolean,
): Promise<boolean> {
  if (missed) {
    const misses = await env.DB.prepare(
      `INSERT INTO usage_counter (user_id, metric, period, used) VALUES (?1, 'scan_miss', ?2, 1)
       ON CONFLICT (user_id, metric, period) DO UPDATE SET used = used + 1 RETURNING used`,
    )
      .bind(user.id, period)
      .first<{ used: number }>()
    if ((misses?.used ?? 0) > FREE_MISSES) return false
  }
  await env.DB.prepare(
    `UPDATE usage_counter SET used = used - 1
     WHERE user_id = ?1 AND metric = 'scan' AND period = ?2 AND used > 0`,
  )
    .bind(user.id, period)
    .run()
  return true
}
