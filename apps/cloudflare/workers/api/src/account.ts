import { erasePage } from '../../erase.ts'
import { revokeAppleToken } from './apple.ts'
import { hasProAllowance, scanUsage } from './billing.ts'
import type { Env } from './env.ts'
import { displayName } from './garages.ts'
import { HttpError, readJson } from './http.ts'
import type { User } from './session.ts'

const LANGUAGES = ['en', 'ms', 'zh']
const MAX_PREFS = 4_000

export async function accountInfo(env: Env, user: User) {
  const [pro, usage, settings, subscription] = await Promise.all([
    hasProAllowance(env, user.id),
    scanUsage(env, user),
    env.DB.prepare('SELECT language, prefs FROM user_settings WHERE user_id = ?1')
      .bind(user.id)
      .first<{ language: string; prefs: string }>(),
    env.DB.prepare(
      'SELECT is_pro, store, period_type, will_renew, expires_at FROM subscription WHERE user_id = ?1',
    )
      .bind(user.id)
      .first<{
        is_pro: number
        store: string | null
        period_type: string | null
        will_renew: number
        expires_at: number | null
      }>(),
  ])
  return {
    user: { id: user.id, email: user.email, name: displayName(user) },
    pro,
    scans: usage,
    settings: {
      language: settings?.language ?? null,
      prefs: settings ? (JSON.parse(settings.prefs) as Record<string, unknown>) : {},
    },
    subscription: subscription?.is_pro
      ? {
          store: subscription.store,
          trial: subscription.period_type === 'trial',
          renews: subscription.will_renew === 1,
          expires_at: subscription.expires_at,
        }
      : null,
  }
}

export async function updateAccount(request: Request, env: Env, user: User): Promise<void> {
  const body = await readJson<{ name?: unknown; language?: unknown; prefs?: unknown }>(request)
  const now = Date.now()
  const statements: D1PreparedStatement[] = []
  if (typeof body.name === 'string') {
    const name = body.name.trim().slice(0, 40)
    if (!name) throw new HttpError(400, 'bad_name')
    statements.push(
      env.DB.prepare('UPDATE "user" SET "name" = ?1, "updatedAt" = ?2 WHERE "id" = ?3').bind(
        name,
        new Date(now).toISOString(),
        user.id,
      ),
    )
  }
  if (body.language !== undefined || body.prefs !== undefined) {
    const language = LANGUAGES.includes(body.language as string) ? (body.language as string) : null
    const prefs = body.prefs === undefined ? null : JSON.stringify(body.prefs)
    if (prefs && prefs.length > MAX_PREFS) throw new HttpError(413, 'too_large')
    statements.push(
      env.DB.prepare(
        `INSERT INTO user_settings (user_id, language, prefs, updated_at)
         VALUES (?1, COALESCE(?2, 'en'), COALESCE(?3, '{}'), ?4)
         ON CONFLICT (user_id) DO UPDATE SET
           language = COALESCE(?2, language), prefs = COALESCE(?3, prefs), updated_at = ?4`,
      ).bind(user.id, language, prefs, now),
    )
  }
  if (statements.length) await env.DB.batch(statements)
}

/**
 * Deletes somebody for good: their garage with everything in it, their files,
 * and their sign-in. In a garage they only joined, the vehicles are not theirs,
 * so their entries stay and their name comes off the account.
 */
export async function deleteAccount(env: Env, user: User): Promise<void> {
  await revokeAppleToken(env, user.id)
  const [queued] = await env.DB.batch<{ garage_id: string }>([
    env.DB.prepare(`INSERT INTO erase_garage(garage_id,queued_at)
      SELECT id,?2 FROM garage WHERE owner_id=?1 RETURNING garage_id`).bind(user.id, Date.now()),
    // Other members' phones have to hear about it.
    env.DB.prepare(
      `UPDATE garage SET rev = rev + 1 WHERE id IN
         (SELECT garage_id FROM garage_member WHERE user_id = ?1 AND role = 'member')`,
    ).bind(user.id),
    env.DB.prepare(
      `UPDATE person SET user_id = NULL, rev = (SELECT rev FROM garage WHERE id = person.garage_id)
       WHERE user_id = ?1`,
    ).bind(user.id),
    env.DB.prepare('DELETE FROM "verification" WHERE "identifier" = ?1').bind(
      `sign-in-otp-${user.email}`,
    ),
    // Everything else goes with the user (ON DELETE CASCADE).
    env.DB.prepare('DELETE FROM "user" WHERE "id" = ?1').bind(user.id),
  ])
  const garage = queued?.results[0]?.garage_id
  // Access has gone. Try one page now, then let jobs finish and check for late uploads.
  if (garage)
    await erasePage(env.MEDIA, garage).catch(() => console.warn('Garage erasure deferred'))
}
