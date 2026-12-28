import type { PriceWeek } from '@kete/shared'
import { LANGUAGES, ORIGIN } from './site.ts'

/**
 * kete.my is files. The Worker sends www to the address without it, picks a language at
 * `/`, and passes on what the API Worker has: prices, the two documents, the drawings.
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

/** The week in force, out of the two years the API sends, or null from a reply that is not one. */
export function liveRates(body: unknown, today: string): LiveRates | null {
  const { prices, reference } = (body ?? {}) as {
    prices?: PriceWeek[]
    reference?: {
      budi95: { quota: LiveRates['quota'] }
      home: { flatSen: number }
      publicCharge: { acSen: number; dcSen: number }
    }
  }
  const week = prices?.filter((w) => w.date <= today).sort((a, b) => (a.date < b.date ? 1 : -1))[0]
  if (!week || !reference) return null
  return {
    week,
    quota: reference.budi95.quota,
    home: reference.home.flatSen,
    ac: reference.publicCharge.acSen,
    dc: reference.publicCharge.dcSen,
  }
}

const malaysianDay = (now: number) => new Date(now + 8 * 3_600_000).toISOString().slice(0, 10)

async function prices(request: Request, env: Env): Promise<Response> {
  const reply = await env.API.fetch(new Request(new URL('/v1/reference', request.url)))
  const rates = reply.ok ? liveRates(await reply.json(), malaysianDay(Date.now())) : null
  if (!rates) return new Response(null, { status: 502, headers: { 'cache-control': 'no-store' } })
  return Response.json(rates, { headers: { 'cache-control': 'public, max-age=900' } })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
    const url = new URL(request.url)
    if (url.hostname.startsWith('www.'))
      return Response.redirect(`${ORIGIN}${url.pathname}${url.search}`, 301)
    if (url.pathname === '/')
      return new Response(null, {
        status: 302,
        headers: {
          location: `/${languageOf(request.headers.get('accept-language'))}/`,
          vary: 'accept-language',
          'cache-control': 'private, no-store',
        },
      })
    if (url.pathname === '/prices.json') return prices(request, env)
    // The two documents and the 3D drawings are the API Worker's, and stay in one place.
    if (/^\/(?:privacy|terms|cars\/[^/]+)$/.test(url.pathname))
      return env.API.fetch(new Request(url, { method: request.method }))
    return env.ASSETS.fetch(request)
  },
}
