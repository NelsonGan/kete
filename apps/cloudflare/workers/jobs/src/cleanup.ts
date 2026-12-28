import { DAY_MS, monthOf, shiftMonth } from '@kete/shared'
import type { Env } from './env.ts'

export async function cleanup({ DB }: Env, now = Date.now()) {
  // Better Auth dates can be ISO strings or epoch milliseconds.
  const expired = `CASE WHEN typeof(expiresAt) = 'text' THEN julianday(expiresAt) <= julianday(?1)
    ELSE expiresAt <= ?2 END`
  const result = await DB.batch([
    ...['session', 'verification'].map((table) =>
      DB.prepare(`DELETE FROM "${table}" WHERE ${expired}`).bind(new Date(now).toISOString(), now),
    ),
    DB.prepare('DELETE FROM rateLimit WHERE lastRequest < ?').bind(now - DAY_MS),
    DB.prepare('DELETE FROM garage_invite WHERE expires_at <= ?').bind(now),
    DB.prepare('DELETE FROM usage_counter WHERE period < ?').bind(shiftMonth(monthOf(now), -13)),
  ])
  return { deleted: result.reduce((sum, r) => sum + r.meta.changes, 0) }
}
