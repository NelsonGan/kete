import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { networkOf } from '../../network.ts'
import { FREE_MISSES } from '../src/billing.ts'
import { DAILY } from '../src/limits.ts'
import { REVIEWER, world } from './fixture.ts'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

const DAY = 86_400_000
const EMAIL = 'somebody@example.test'

/** A world with a mailer, where each request comes from a network of its own. */
function mailing(t: Parameters<typeof world>[0], refuse?: () => Promise<never>) {
  const codes: string[] = []
  const w = world(t, {
    EMAIL: {
      send: async (m: { text: string }) => {
        await refuse?.()
        codes.push(/(\d{6})/.exec(m.text)?.[1] ?? '')
      },
    } as unknown as SendEmail,
    EMAIL_FROM: 'hello@example.test',
  })
  let from = 0
  const post = (path: string, body: unknown) => {
    from += 1
    return w.call('POST', path, {
      body,
      headers: { 'cf-connecting-ip': `198.51.${from >> 8}.${from & 255}` },
    })
  }
  const ask = (email = EMAIL) =>
    post('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' })
  const enter = (otp: string, email = EMAIL) => post('/api/auth/sign-in/email-otp', { email, otp })
  const wrong = () => (codes.at(-1) === '000000' ? '111111' : '000000')
  const used = (metric: string) =>
    w.app.prepare('SELECT SUM(used) AS n FROM sign_in_limit WHERE metric = ?').get(metric)?.n ?? 0
  return { ...w, codes, ask, enter, wrong, used }
}

test('an address is sent so many codes a day, however it is written, and more the next', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 29, 2) })
  const w = mailing(t)
  for (let i = 0; i < DAILY.code_sent; i += 1) {
    assert.equal((await w.ask(i % 2 ? EMAIL : EMAIL.toUpperCase())).status, 200)
  }
  const over = await w.ask()
  assert.deepEqual([over.status, over.body], [429, { error: 'slow_down' }])
  assert.equal(w.codes.length, DAILY.code_sent)
  assert.equal((await w.ask('another@example.test')).status, 200)
  t.mock.timers.tick(DAY)
  assert.equal((await w.ask()).status, 200)
})

test('codes asked for together cannot share the last one', async (t) => {
  const w = mailing(t)
  for (let i = 1; i < DAILY.code_sent; i += 1) await w.ask()
  const together = await Promise.all([w.ask(), w.ask(), w.ask()])
  assert.deepEqual(together.map((r) => r.status).sort(), [200, 429, 429])
})

test('wrong codes count across every code sent, and then the right one waits too', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 29, 2) })
  const w = mailing(t)
  for (let i = 0; i < DAILY.code_failed; i += 1) {
    if (i % 4 === 0) await w.ask()
    assert.equal((await w.enter(w.wrong())).status, 400)
  }
  const right = w.codes.at(-1) as string
  const over = await w.enter(right, EMAIL.toUpperCase())
  assert.deepEqual([over.status, over.body], [429, { error: 'slow_down' }])
  t.mock.timers.tick(DAY)
  await w.ask()
  assert.equal((await w.enter(w.codes.at(-1) as string)).status, 200)
})

test('a sign-in that works is not counted', async (t) => {
  const w = mailing(t)
  await w.ask()
  await w.enter(w.wrong())
  assert.equal((await w.enter(w.codes.at(-1) as string)).status, 200)
  assert.equal(w.used('code_failed'), 1)
})

test('a request for a code that is refused is not counted', async (t) => {
  const w = mailing(t)
  assert.equal((await w.ask('not-an-address')).status, 400)
  assert.equal(w.used('code_sent'), 0)
})

test('a code the mailer refused is not counted', async (t) => {
  const w = mailing(t, async () => Promise.reject(new Error('mailer down')))
  await w.ask()
  assert.equal(w.used('code_sent'), 0)
})

test('only a code that was compared and was wrong counts', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 29, 2) })
  const w = mailing(t)
  await w.ask()
  for (let i = 0; i < 5; i += 1) await w.enter(w.wrong())
  assert.equal(w.used('code_failed'), 5)
  assert.equal((await w.enter(w.codes.at(-1) as string)).status, 403)
  await w.ask()
  t.mock.timers.tick(11 * 60_000)
  assert.equal((await w.enter(w.codes.at(-1) as string)).status, 400)
  assert.equal(w.used('code_failed'), 5)
})

test('no address is kept beside its counts', async (t) => {
  const w = mailing(t)
  await w.ask()
  await w.enter(w.wrong())
  const rows = w.app.prepare('SELECT * FROM sign_in_limit').all()
  assert.equal(rows.length, 2)
  assert.doesNotMatch(JSON.stringify(rows), /somebody|example/)
})

test('reviewers sign in as often as they need', async (t) => {
  const w = mailing(t)
  for (let i = 0; i < DAILY.code_failed + 2; i += 1) {
    assert.equal((await w.ask(REVIEWER)).status, 200)
    assert.equal((await w.enter('482913', REVIEWER)).status, 200)
  }
  assert.equal(w.codes.length, 0)
})

test('a network is an IPv4 address or an IPv6 /64, however it is written', () => {
  for (const [ip, network] of [
    ['203.0.113.7', '203.0.113.7'],
    ['2001:db8:1:2:3:4:5:6', '2001:db8:1:2::/64'],
    ['2001:0DB8:0001:0002::9', '2001:db8:1:2::/64'],
    ['2001:db8::1', '2001:db8:0:0::/64'],
    ['2001:db8:1:3::9', '2001:db8:1:3::/64'],
    ['::1', '0:0:0:0::/64'],
    ['fe80::', 'fe80:0:0:0::/64'],
    ['::ffff:203.0.113.7', '203.0.113.7'],
    ['::FFFF:cb00:7107', '203.0.113.7'],
    ['0:0:0:0:0:ffff:203.0.113.7', '203.0.113.7'],
    ['unknown', 'unknown'],
    ['1:2:nonsense', '1:2:nonsense'],
  ] as const)
    assert.equal(networkOf(ip), network, ip)
})

test('sign-in, invites and public reads are limited by network', async (t) => {
  const keys: Record<string, string[]> = { auth: [], api: [] }
  const limiter = (name: string) =>
    ({
      limit: async ({ key }: { key: string }) => {
        keys[name]?.push(key)
        return { success: true }
      },
    }) as unknown as RateLimit
  const w = world(t, { AUTH_LIMITER: limiter('auth'), API_LIMITER: limiter('api') })
  const headers = { 'cf-connecting-ip': '2001:db8:1:2:aaaa::1' }
  await w.call('POST', '/api/auth/sign-in/email-otp', {
    body: { email: EMAIL, otp: '000000' },
    headers,
  })
  await w.call('GET', '/v1/invites/none', { headers })
  await w.call('GET', '/v1/places?q=shell', { headers })
  assert.deepEqual(keys, {
    auth: ['2001:db8:1:2::/64', '2001:db8:1:2::/64'],
    api: ['2001:db8:1:2::/64'],
  })
})

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])
const scans = (w: ReturnType<typeof world>) =>
  Object.fromEntries(
    w.app
      .prepare('SELECT metric, used FROM usage_counter')
      .all()
      .map((r) => [r.metric, r.used]),
  )

test('an answer that cannot be read is a miss, and counts once the free ones are gone', async (t) => {
  const w = world(t, {
    AI: { run: async () => ({ response: 'A petrol pump.' }) } as unknown as Ai,
  })
  const { token } = await w.signIn()
  const scan = () => w.call('POST', '/v1/scan', { token, body: JPEG })
  for (let i = 0; i < FREE_MISSES; i += 1) {
    const { status, body } = await scan()
    assert.deepEqual([status, body.result.kind, body.scans.used], [200, 'unclear', 0])
  }
  assert.deepEqual(scans(w), { scan: 0, scan_miss: FREE_MISSES })
  assert.equal((await scan()).body.scans.used, 1)
  assert.deepEqual(scans(w), { scan: 1, scan_miss: FREE_MISSES + 1 })
})

test('one reader answering is a miss even when the other is down', async (t) => {
  const w = world(t, {
    OPENROUTER_API_KEY: 'key',
    AI: { run: async () => Promise.reject(new Error('down')) } as unknown as Ai,
  })
  const { token } = await w.signIn()
  globalThis.fetch = async () =>
    Response.json({ choices: [{ message: { content: 'A petrol pump.' } }] })
  assert.equal((await w.call('POST', '/v1/scan', { token, body: JPEG })).status, 200)
  assert.deepEqual(scans(w), { scan: 0, scan_miss: 1 })
})

test('a photo no model answered about is never counted', async (t) => {
  const w = world(t, {
    OPENROUTER_API_KEY: 'key',
    AI: { run: async () => Promise.reject(new Error('down')) } as unknown as Ai,
  })
  const { token } = await w.signIn()
  // A provider can report its own failure with a 200.
  const failures = [
    { error: { message: 'busy' } },
    { response: null },
    { choices: [{ error: { code: 502 }, message: { content: '' } }] },
    { choices: [{ message: { content: null } }] },
  ]
  let next = 0
  globalThis.fetch = async () => Response.json(failures[next++ % failures.length])
  for (let i = 0; i <= FREE_MISSES; i += 1)
    assert.equal((await w.call('POST', '/v1/scan', { token, body: JPEG })).status, 503)
  assert.deepEqual(scans(w), { scan: 0 })
})
