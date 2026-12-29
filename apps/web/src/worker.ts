import { isDateString, type PriceWeek } from '@kete/shared'
import { readMessage, supportEmail } from './message.ts'
import { LANGUAGES, ORIGIN } from './site.ts'

/**
 * kete.my is files. The Worker sends www to the address without it, picks a language at
 * `/`, passes on what the API Worker has: prices, the two documents, the drawings, and
 * emails us what is sent with the contact form.
 */
interface Fetcher {
  fetch(request: Request): Promise<Response>
}
export interface Env {
  ASSETS: Fetcher
  API: Fetcher
  EMAIL: { send(email: ReturnType<typeof supportEmail>): Promise<unknown> }
  /** Messages from one address on the network, per minute. */
  CONTACT_LIMITER: { limit(options: { key: string }): Promise<{ success: boolean }> }
}

/** What the page asks for: this week's prices and the rates it works with. */
export interface LiveRates {
  week: PriceWeek
  quota: { from: string; litres: number }[]
  home: number
  ac: number
  dc: number
}

/** The first of our languages in the browser's list. English when it names neither. */
export function languageOf(header: string | null): (typeof LANGUAGES)[number] {
  const wanted = (header ?? '')
    .split(',')
    .map((part) => {
      const [tag = '', ...options] = part.trim().toLowerCase().split(';')
      const q = options.map((o) => /^\s*q=([\d.]+)/.exec(o)?.[1]).find(Boolean)
      return { tag: tag.split('-')[0], q: q === undefined ? 1 : Number(q) }
    })
    .filter((l) => l.q > 0)
    .sort((a, b) => b.q - a.q)
  for (const { tag } of wanted) {
    const found = LANGUAGES.find((l) => l === tag)
    if (found) return found
  }
  return 'en'
}

const GRADES = [
  'ron95',
  'ron95_budi',
  'ron97',
  'diesel',
  'diesel_budi',
  'diesel_east',
] as const satisfies (keyof PriceWeek)[]
const isPrice = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0

/**
 * The week in force, out of the two years the API sends. Null when anything the page
 * works with is missing, because a price that is not there would read as free petrol.
 */
export function liveRates(body: unknown, today: string): LiveRates | null {
  const { prices, reference } = (body ?? {}) as {
    prices?: PriceWeek[]
    reference?: {
      budi95?: { quota?: LiveRates['quota'] }
      home?: { flatSen?: number }
      publicCharge?: { acSen?: number; dcSen?: number }
    }
  }
  if (!Array.isArray(prices)) return null
  const week = prices
    .filter((w) => isDateString(w?.date) && w.date <= today)
    .sort((a, b) => (a.date < b.date ? 1 : -1))[0]
  const quota = reference?.budi95?.quota
  const home = reference?.home?.flatSen
  const ac = reference?.publicCharge?.acSen
  const dc = reference?.publicCharge?.dcSen
  if (!week || !GRADES.every((grade) => isPrice(week[grade]))) return null
  if (
    !Array.isArray(quota) ||
    !quota.length ||
    !quota.every((q) => isDateString(q?.from) && isPrice(q.litres))
  )
    return null
  if (!isPrice(home) || !isPrice(ac) || !isPrice(dc)) return null
  return { week, quota, home, ac, dc }
}

const malaysianDay = (now: number) => new Date(now + 8 * 3_600_000).toISOString().slice(0, 10)

async function prices(request: Request, env: Env): Promise<Response> {
  let rates: LiveRates | null = null
  try {
    const reply = await env.API.fetch(new Request(new URL('/v1/reference', request.url)))
    if (reply.ok) rates = liveRates(await reply.json(), malaysianDay(Date.now()))
  } catch {
    // The page has the week it was built with.
  }
  if (!rates) return new Response(null, { status: 502, headers: { 'cache-control': 'no-store' } })
  return Response.json(rates, { headers: { 'cache-control': 'public, max-age=900' } })
}

/** More than the longest message there can be, in the characters that take the most room. */
const LONGEST = 40_000

/** Emails a message to us and keeps no copy. */
async function contact(request: Request, env: Env): Promise<Response> {
  const answer = (status: number) =>
    new Response(null, { status, headers: { 'cache-control': 'no-store' } })
  // Another site cannot send JSON here without asking first, and nothing says yes to it.
  if (!request.headers.get('content-type')?.startsWith('application/json')) return answer(415)
  const key = request.headers.get('cf-connecting-ip') ?? 'unknown'
  if (!(await env.CONTACT_LIMITER.limit({ key })).success) return answer(429)
  if (Number(request.headers.get('content-length') ?? 0) > LONGEST) return answer(413)
  let body: Record<string, unknown> | null = null
  try {
    body = await request.json()
  } catch {
    return answer(400)
  }
  // Nobody sees this field, so only a program fills it in. It is told that it worked.
  if (body?.company) return answer(204)
  const message = readMessage(body)
  if (!message) return answer(400)
  try {
    await env.EMAIL.send(supportEmail(message))
  } catch (error) {
    // The reason only: what was written is not for the logs.
    console.error('[kete-web] contact form', (error as { code?: string })?.code ?? 'failed')
    return answer(502)
  }
  return answer(204)
}

/**
 * Never kept. While a deploy spreads, a script can be asked for where it has not arrived
 * yet, and files under a hash are otherwise kept for a year.
 */
async function missing(url: URL, env: Env): Promise<Response> {
  const page = await env.ASSETS.fetch(new Request(new URL('/404/', url)))
  const headers = new Headers(page.headers)
  headers.set('cache-control', 'no-store')
  headers.delete('etag')
  return new Response(page.ok ? page.body : 'Not found', { status: 404, headers })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (request.method === 'POST' && url.pathname === '/contact') return contact(request, env)
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
    if (url.hostname.startsWith('www.'))
      return Response.redirect(`${ORIGIN}${url.pathname}${url.search}`, 301)
    // Neither has a page of its own: they lead to the visitor's language.
    const path = { '/': '', '/contact': 'contact/', '/contact/': 'contact/' }[url.pathname]
    if (path !== undefined)
      return new Response(null, {
        status: 302,
        headers: {
          location: `/${languageOf(request.headers.get('accept-language'))}/${path}`,
          vary: 'accept-language',
          'cache-control': 'private, no-store',
        },
      })
    if (url.pathname === '/prices.json') return prices(request, env)
    // The two documents and the 3D drawings are the API Worker's, and stay in one place.
    if (/^\/(?:privacy|terms|cars\/[^/]+)$/.test(url.pathname))
      return env.API.fetch(new Request(url, { method: request.method }))
    const file = await env.ASSETS.fetch(request)
    return file.status === 404 ? missing(url, env) : file
  },
}
