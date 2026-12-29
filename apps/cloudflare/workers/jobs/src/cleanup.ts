import { DAY_MS, dateOf, monthOf, shiftMonth } from '@kete/shared'
import { erasePage } from '../../erase.ts'
import type { Env } from './env.ts'

/** Long enough for a phone that was away to send the entry a photo belongs to. */
const ORPHAN_DAYS = 30
const PAGE = 500
const MINUTE = 60_000

/**
 * Photos no entry or paper mentions: taken off one, or left when it was deleted.
 * The record goes only after the file, so a failure is found again next time.
 */
async function orphans({ DB, MEDIA }: Env, now: number): Promise<number> {
  const { results } = await DB.prepare(
    `WITH used AS (
       SELECT entry.garage_id, j.value AS id FROM entry, json_each(entry.media) j WHERE entry.media != '[]'
       UNION SELECT document.garage_id, j.value FROM document, json_each(document.media) j
         WHERE document.media != '[]'
     )
     SELECT media.id, media.garage_id FROM media
     LEFT JOIN used ON used.garage_id = media.garage_id AND used.id = media.id
     WHERE used.id IS NULL AND media.created_at < ?1 ORDER BY media.created_at LIMIT ${PAGE}`,
  )
    .bind(now - ORPHAN_DAYS * DAY_MS)
    .all<{ id: string; garage_id: string }>()
  if (!results.length) return 0
  await MEDIA.delete(results.map((r) => `g/${r.garage_id}/${r.id}`))
  await DB.prepare('DELETE FROM media WHERE id IN (SELECT value FROM json_each(?1))')
    .bind(JSON.stringify(results.map((r) => r.id)))
    .run()
  return results.length
}

export async function cleanup(env: Env, now = Date.now()) {
  const { DB } = env
  // Leave room in the 15-minute cron window for a slow last page.
  const deadline = Date.now() + 12 * MINUTE
  // Better Auth dates can be ISO strings or epoch milliseconds.
  const expired = `CASE WHEN typeof(expiresAt) = 'text' THEN julianday(expiresAt) <= julianday(?1)
    ELSE expiresAt <= ?2 END`
  const result = await DB.batch([
    ...['session', 'verification'].map((table) =>
      DB.prepare(`DELETE FROM "${table}" WHERE ${expired}`).bind(new Date(now).toISOString(), now),
    ),
    DB.prepare('DELETE FROM rateLimit WHERE lastRequest < ?').bind(now - DAY_MS),
    DB.prepare('DELETE FROM sign_in_limit WHERE day < ?').bind(dateOf(now)),
    DB.prepare('DELETE FROM garage_invite WHERE expires_at <= ?').bind(now),
    DB.prepare('DELETE FROM usage_counter WHERE period < ?').bind(shiftMonth(monthOf(now), -13)),
  ])
  // Wait an hour for any uploads that had already passed the membership check.
  let photos = 0
  let moreFiles = true
  let moreGarages = true
  while ((moreFiles || moreGarages) && Date.now() < deadline) {
    if (moreGarages) {
      const { results } = await DB.prepare(
        'SELECT garage_id FROM erase_garage WHERE queued_at < ?1 ORDER BY queued_at LIMIT 1',
      )
        .bind(now - 60 * MINUTE)
        .all<{ garage_id: string }>()
      const garage = results[0]?.garage_id
      if (!garage) moreGarages = false
      else if (await erasePage(env.MEDIA, garage)) {
        await DB.prepare('DELETE FROM erase_garage WHERE garage_id = ?1').bind(garage).run()
      }
    }
    if (moreFiles && Date.now() < deadline) {
      const count = await orphans(env, now)
      photos += count
      moreFiles = count === PAGE
    }
  }
  return { deleted: result.reduce((sum, r) => sum + r.meta.changes, 0), photos }
}
