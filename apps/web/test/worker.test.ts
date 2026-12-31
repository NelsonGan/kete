import assert from 'node:assert/strict'
import { test } from 'node:test'
import { languageOf } from '../../cloudflare/workers/language.ts'
import worker, { type Env, liveRates } from '../src/worker.ts'

const week = (date: string) => ({
  date,
  ron95: 337,
  ron95_budi: 199,
  ron97: 370,
  diesel: 422,
  diesel_budi: 210,
  diesel_east: 422,
})
const reference = {
  budi95: { quota: [{ from: '2026-09-01', litres: 300 }] },
  home: { flatSen: 44.43 },
  publicCharge: { acSen: 100, dcSen: 150 },
}

function env(reply: () => Response) {
  const asked: string[] = []
  const answer = (from: string, make: () => Response) => ({
    fetch: async (request: Request) => {
      asked.push(`${from} ${new URL(request.url).pathname}`)
      return make()
    },
  })
  const sent: unknown[] = []
  const it: Env = {
    API: answer('api', reply),
    ASSETS: answer('file', () => new Response('file')),
    EMAIL: { send: async (email) => sent.push(email) },
    CONTACT_LIMITER: { limit: async () => ({ success: true }) },
  }
  return { it, asked, sent }
}
const get = (path: string, headers = {}) => new Request(`https://kete.my${path}`, { headers })

test('the first of our languages in the list wins, by weight', () => {
  assert.equal(languageOf(null), 'en')
  assert.equal(languageOf('ms-MY,ms;q=0.9,en;q=0.8'), 'ms')
  assert.equal(languageOf('zh-MY,en-GB;q=0.8,ms;q=0.7'), 'zh')
  assert.equal(languageOf('en;q=0.4, ms;q=0.9'), 'ms')
  assert.equal(languageOf('ta-MY,en-GB;q=0.8,ms;q=0.7'), 'en')
  assert.equal(languageOf('ms;q=0, fr'), 'en')
})

test('/ sends a visitor to their language and is never kept', async () => {
  const { it } = env(() => new Response())
  const reply = await worker.fetch(get('/', { 'accept-language': 'ms' }), it)
  assert.equal(reply.status, 302)
  assert.equal(reply.headers.get('location'), '/ms/')
  const tagged = await worker.fetch(get('/?utm_source=tiktok', { 'accept-language': 'ms' }), it)
  assert.equal(tagged.headers.get('location'), '/ms/?utm_source=tiktok')
  assert.match(reply.headers.get('cache-control') ?? '', /no-store/)
})

test('/contact leads to the form in their language', async () => {
  const { it } = env(() => new Response())
  for (const path of ['/contact', '/contact/']) {
    const reply = await worker.fetch(get(path, { 'accept-language': 'zh-CN' }), it)
    assert.equal(reply.status, 302)
    assert.equal(reply.headers.get('location'), '/zh/contact/')
  }
})

test('each document leads to the visitor’s language, with or without the slash', async () => {
  const { it, asked } = env(() => new Response())
  for (const name of ['privacy', 'terms', 'delete-account'])
    for (const path of [`/${name}`, `/${name}/`]) {
      const reply = await worker.fetch(get(path, { 'accept-language': 'ms-MY,ms;q=0.9' }), it)
      assert.equal(reply.status, 302)
      assert.equal(reply.headers.get('location'), `/ms/${name}/`)
    }
  assert.deepEqual(asked, [])
})

test('www goes to the address without it', async () => {
  const { it } = env(() => new Response())
  const reply = await worker.fetch(new Request('https://www.kete.my/terms'), it)
  assert.equal(reply.status, 301)
  assert.equal(reply.headers.get('location'), 'https://kete.my/terms')
})

test('prices are the week in force, not the one announced for tomorrow', () => {
  const prices = [week('2026-12-31'), week('2026-12-24'), week('2026-12-17')]
  assert.equal(liveRates({ prices, reference }, '2026-12-30')?.week.date, '2026-12-24')
  assert.equal(liveRates({ prices, reference }, '2026-12-31')?.week.date, '2026-12-31')
  assert.equal(liveRates({ prices: [], reference }, '2026-12-31'), null)
  assert.equal(liveRates(null, '2026-12-31'), null)
  const odd = [week('2026-12-2?'), ...prices]
  assert.equal(liveRates({ prices: odd, reference }, '2026-12-30')?.week.date, '2026-12-24')
  const { ron95_budi: _, ...partial } = week('2026-12-24')
  assert.equal(liveRates({ prices: [partial], reference }, '2026-12-31'), null)
  assert.equal(liveRates({ prices, reference: { ...reference, home: {} } }, '2026-12-31'), null)
})

test('prices are trimmed and kept a while, and a failure is not kept', async () => {
  const good = env(() => Response.json({ prices: [week('2026-01-01')], reference }))
  const reply = await worker.fetch(get('/prices.json'), good.it)
  assert.deepEqual(Object.keys(await reply.json()), ['week', 'quota', 'home', 'ac', 'dc'])
  assert.match(reply.headers.get('cache-control') ?? '', /max-age=900/)
  const bad = await worker.fetch(
    get('/prices.json'),
    env(() => new Response('', { status: 500 })).it,
  )
  assert.equal(bad.status, 502)
  const garbled = await worker.fetch(get('/prices.json'), env(() => new Response('<html>')).it)
  assert.equal(garbled.status, 502)
  assert.equal(bad.headers.get('cache-control'), 'no-store')
})

test('only the drawings are passed on', async () => {
  const { it, asked } = env(() => new Response('api'))
  for (const path of ['/cars/index.json', '/v1/account', '/cars/a/b'])
    await worker.fetch(get(path), it)
  assert.deepEqual(asked, ['api /cars/index.json', 'file /v1/account', 'file /cars/a/b'])
  const post = new Request('https://kete.my/privacy', { method: 'POST' })
  assert.equal((await worker.fetch(post, it)).status, 405)
})

test('a missing file is a 404 that nobody keeps', async () => {
  const kept = { 'cache-control': 'public, max-age=31536000, immutable', etag: '"a"' }
  const { it } = env(() => new Response())
  it.ASSETS = {
    fetch: async (request) =>
      new URL(request.url).pathname === '/404/'
        ? new Response('There is no page here', { headers: kept })
        : new Response(null, { status: 404, headers: kept }),
  }
  const reply = await worker.fetch(get('/_a/main.00000000.js'), it)
  assert.equal(reply.status, 404)
  assert.equal(reply.headers.get('cache-control'), 'no-store')
  assert.equal(reply.headers.get('etag'), null)
  assert.match(await reply.text(), /no page here/)
})

test('the contact form is emailed once, and says when it was not', async () => {
  const typed = { name: 'Aina', email: 'aina@example.test', message: 'Hello', company: '' }
  const post = (body: unknown, type = 'application/json') =>
    new Request('https://kete.my/contact', {
      method: 'POST',
      headers: { 'content-type': type },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  const { it, sent } = env(() => new Response())
  const status = async (request: Request) => (await worker.fetch(request, it)).status
  assert.equal(await status(post(typed)), 204)
  assert.equal(sent.length, 1)
  // A program is told that it worked. Nothing is sent for it, or for a bad request.
  assert.equal(await status(post({ ...typed, company: 'Acme' })), 204)
  assert.equal(await status(post({ ...typed, email: 'aina' })), 400)
  assert.equal(await status(post('{')), 400)
  assert.equal(await status(post('null')), 400)
  assert.equal(await status(post(typed, 'text/plain')), 415)
  assert.equal(await status(post(typed, 'application/jsonp')), 415)
  // Streamed, so no header says how long it is.
  const long = new Request('https://kete.my/contact', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: new Blob([JSON.stringify({ ...typed, more: 'a'.repeat(48_000) })]).stream(),
    duplex: 'half',
  } as RequestInit)
  assert.equal(await status(long), 413)
  it.CONTACT_LIMITER.limit = async () => ({ success: false })
  assert.equal(await status(post(typed)), 429)
  it.CONTACT_LIMITER.limit = async () => ({ success: true })
  assert.equal(sent.length, 1)
  it.EMAIL.send = async () => {
    throw new Error('down')
  }
  assert.equal(await status(post(typed)), 502)
})

test('messages are limited by network, an IPv6 one by its /64', async () => {
  const { it } = env(() => new Response())
  const keys: string[] = []
  it.CONTACT_LIMITER.limit = async ({ key }: { key: string }) => {
    keys.push(key)
    return { success: false }
  }
  for (const ip of ['2001:db8:1:2::1', '2001:db8:1:2:ffff::9'])
    await worker.fetch(
      new Request('https://kete.my/contact', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
        body: '{}',
      }),
      it,
    )
  assert.deepEqual(keys, ['2001:db8:1:2::/64', '2001:db8:1:2::/64'])
})

test('a page is marked for a browser that asks not to be tracked only in its request', async () => {
  for (const [headers, marked] of [
    [{}, false],
    [{ dnt: '0' }, false],
    [{ dnt: '1' }, true],
    [{ 'sec-gpc': '1', 'if-none-match': '"old"' }, true],
  ] as const) {
    const { it } = env(() => new Response())
    let asked: Request | undefined
    it.ASSETS = {
      fetch: async (request) => {
        asked = request
        return new Response('<!doctype html>\n<html lang="en"><p>Kete</p>', {
          headers: { 'content-type': 'text/html; charset=utf-8', etag: '"new"' },
        })
      },
    }
    const reply = await worker.fetch(get('/en/', headers), it)
    assert.equal((await reply.text()).includes('<html data-quiet lang="en">'), marked)
    // Kept, it would outlast the wish. Asked about by its old tag, it would come unmarked.
    assert.equal(reply.headers.get('cache-control') === 'no-store', marked)
    assert.equal(reply.headers.has('etag'), !marked)
    if (marked) assert.equal(asked?.headers.has('if-none-match'), false)
  }
})

test('a marked page without its last slash is still sent to the one with it', async () => {
  const { it } = env(() => new Response())
  let asked: Request | undefined
  it.ASSETS = {
    fetch: async (request) => {
      asked = request
      return new Response(null, { status: 307, headers: { location: '/en/privacy/' } })
    },
  }
  const reply = await worker.fetch(get('/en/privacy', { dnt: '1' }), it)
  assert.equal(asked?.redirect, 'manual')
  assert.equal(reply.status, 307)
  assert.equal(reply.headers.get('location'), '/en/privacy/')
})
