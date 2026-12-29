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

/**
 * Who a network limit counts: an IPv4 address, or the /64 an IPv6 one is in,
 * which is what one connection is given. An IPv4 address written as IPv6 is
 * the IPv4 address.
 */
export function networkOf(ip: string): string {
  if (!ip.includes(':')) return ip
  const text = ip
    .toLowerCase()
    .replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/, (_, a, b, c, d) =>
      [Number(a) * 256 + Number(b), Number(c) * 256 + Number(d)]
        .map((n) => n.toString(16))
        .join(':'),
    )
  const [head = '', tail] = text.split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length)
  const groups = [...left, ...Array<string>(zeros).fill('0'), ...right]
  if (groups.length !== 8 || !groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return ip
  const parts = groups.map((g) => Number.parseInt(g, 16))
  if (parts.slice(0, 5).every((n) => n === 0) && parts[5] === 0xffff) {
    return parts
      .slice(6)
      .flatMap((n) => [n >> 8, n & 255])
      .join('.')
  }
  return `${parts
    .slice(0, 4)
    .map((n) => n.toString(16))
    .join(':')}::/64`
}
