import { isDateString, type PriceWeek } from '@kete/shared'
import { LANGUAGES, ORIGIN } from './site.ts'

/**
 * kete.my is files. The Worker sends www to the address without it, picks a language at
 * `/`, and passes on what the API Worker has: prices, the documents, the drawings.
 */
interface Fetcher {
  fetch(request: Request): Promise<Response>
}
export interface Env {
  ASSETS: Fetcher
  API: Fetcher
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
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
    const url = new URL(request.url)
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
    // The documents and the 3D drawings are the API Worker's, and stay in one place.
    if (/^\/(?:privacy|terms|delete-account|cars\/[^/]+)$/.test(url.pathname))
      return env.API.fetch(new Request(url, { method: request.method }))
    const file = await env.ASSETS.fetch(request)
    return file.status === 404 ? missing(url, env) : file
  },
}
