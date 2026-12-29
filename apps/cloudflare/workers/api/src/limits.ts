import { dateOf } from '@kete/shared'
import type { Env } from './env.ts'
import { HttpError } from './http.ts'
import { sha256Hex } from './seal.ts'

/** What one address may do in a Malaysian day, across every code it is sent. */
export const DAILY = { code_sent: 10, code_failed: 20 } as const

/**
 * Takes one off an address's allowance for the day, or refuses. Counting and
 * checking are one statement, so requests arriving together cannot share the
 * last one. Answers with the way to give it back.
 */
export async function takeDaily(
  env: Env,
  metric: keyof typeof DAILY,
  email: string,
): Promise<() => Promise<void>> {
  const day = dateOf(Date.now())
  const address = await sha256Hex(`${env.BETTER_AUTH_SECRET}:sign-in-limit:${email}`)
  const row = await env.DB.prepare(
    `INSERT INTO sign_in_limit (address_hash, metric, day, used) VALUES (?1, ?2, ?3, 1)
     ON CONFLICT (address_hash, metric, day) DO UPDATE SET used = used + 1 WHERE used < ?4
     RETURNING used`,
  )
    .bind(address, metric, day, DAILY[metric])
    .first<{ used: number }>()
  if (!row) throw new HttpError(429, 'slow_down')
  return async () => {
    await env.DB.prepare(
      `UPDATE sign_in_limit SET used = used - 1
       WHERE address_hash = ?1 AND metric = ?2 AND day = ?3 AND used > 0`,
    )
      .bind(address, metric, day)
      .run()
  }
}
