import { csv, type Env } from './env.ts'

/**
 * Cloudflare Turnstile in front of mailing a code, so a script cannot use this
 * Worker to write to addresses it does not own. Off until its secret is set;
 * a token that is sent must verify; with TURNSTILE_ENFORCE one is required.
 */
export const TURNSTILE_HEADER = 'x-turnstile-token'

export async function passesTurnstile(request: Request, env: Env): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return true
  const enforce = env.TURNSTILE_ENFORCE === 'true'
  const token = request.headers.get(TURNSTILE_HEADER)?.trim() ?? ''
  if (!token) return !enforce
  if (token.length > 2048) return false
  const form = new FormData()
  form.append('secret', env.TURNSTILE_SECRET_KEY)
  form.append('response', token)
  const ip = request.headers.get('cf-connecting-ip')
  if (ip) form.append('remoteip', ip)
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(5_000),
    })
    const outcome = (await response.json()) as { success?: boolean; hostname?: string }
    const hosts = csv(env.TURNSTILE_HOSTNAMES)
    return (
      outcome.success === true && (hosts.length === 0 || hosts.includes(outcome.hostname ?? ''))
    )
  } catch {
    return !enforce
  }
}
