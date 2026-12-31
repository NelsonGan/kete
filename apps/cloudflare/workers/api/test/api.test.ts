import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { weatherAreas } from '@kete/data'
import { addDays, cellOf, dateOf, FREE, newId } from '@kete/shared'
import { cleanup } from '../../jobs/src/cleanup.ts'
import { FREE_MISSES } from '../src/billing.ts'
import { documentPage } from '../src/pages.ts'
import { bearerToken } from '../src/session.ts'
import { fill, put, REVIEWER, vehicle, world } from './fixture.ts'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])
const makePro = (w: ReturnType<typeof world>, userId: string) =>
  w.app
    .prepare(
      'INSERT OR REPLACE INTO subscription (user_id, is_pro, expires_at, checked_at) VALUES (?, 1, NULL, ?)',
    )
    .run(userId, Date.now())

test('only the sign-in routes the app uses are open', async (t) => {
  const { call } = world(t)
  for (const [method, path] of [
    ['POST', '/api/auth/sign-up/email'],
    ['POST', '/api/auth/forget-password/email-otp'],
    ['GET', '/api/auth/list-sessions'],
    ['POST', '/api/auth/change-email'],
    ['GET', '/api/auth/sign-in/social'],
  ] as const) {
    assert.equal(
      (await call(method, path, { body: method === 'POST' ? {} : undefined })).status,
      404,
      path,
    )
  }
})

test('codes are not mailed for anything but signing in, nor when there is no mailer', async (t) => {
  const { call } = world(t)
  const send = (body: unknown) =>
    call('POST', '/api/auth/email-otp/send-verification-otp', { body })
  assert.equal((await send({ email: REVIEWER, type: 'forget-password' })).status, 400)
  const stranger = await send({ email: 'somebody@example.test', type: 'sign-in' })
  assert.deepEqual([stranger.status, stranger.body.error], [503, 'email_unavailable'])
  assert.deepEqual((await call('GET', '/v1/methods')).body, {
    apple: true,
    google: false,
    email: false,
  })
})

test('the reviewers’ code opens nobody else’s account', async (t) => {
  const mailed: { to: string; text: string }[] = []
  const { call } = world(t, {
    EMAIL: {
      send: async (m: { to: string; text: string }) => void mailed.push(m),
    } as unknown as SendEmail,
    EMAIL_FROM: 'hello@example.test',
  })
  await call('POST', '/api/auth/email-otp/send-verification-otp', {
    body: { email: 'somebody@example.test', type: 'sign-in' },
  })
  const tried = await call('POST', '/api/auth/sign-in/email-otp', {
    body: { email: 'somebody@example.test', otp: '482913' },
  })
  assert.notEqual(tried.status, 200)
  const code = /code is (\d{6})/.exec(mailed[0]?.text ?? '')?.[1]
  const real = await call('POST', '/api/auth/sign-in/email-otp', {
    body: { email: 'somebody@example.test', otp: code },
  })
  assert.equal(real.status, 200)
})

test('the code email is in one language: the account’s, the app’s, or English', async (t) => {
  const mailed: { subject: string; text: string; html: string }[] = []
  const { call } = world(t, {
    EMAIL: {
      send: async (m: (typeof mailed)[number]) => void mailed.push(m),
    } as unknown as SendEmail,
    EMAIL_FROM: 'hello@example.test',
    REVIEW_CODE: undefined,
  })
  const ask = async (email: string, shown?: string) => {
    const sent = await call('POST', '/api/auth/email-otp/send-verification-otp', {
      body: { email, type: 'sign-in' },
      // One phone may only ask three times a minute.
      headers: {
        'cf-connecting-ip': `203.0.113.${mailed.length}`,
        ...(shown ? { 'x-kete-language': shown } : {}),
      },
    })
    assert.equal(sent.status, 200)
    return mailed.at(-1) as (typeof mailed)[number]
  }
  const plain = await ask('a@example.test')
  assert.match(plain.subject, /is your Kete code$/)
  assert.doesNotMatch(plain.text + plain.html, /anda|您/)
  assert.match(plain.html, /<img src="https:\/\/kete\.my\/[^"]+\.png"/)
  const malay = await ask('b@example.test', 'ms')
  assert.match(malay.subject, /ialah kod Kete anda$/)
  assert.doesNotMatch(malay.text + malay.html, /sign-in code|您/)
  assert.match((await ask('c@example.test', 'fr')).subject, /is your Kete code$/)

  const code = /(\d{6})/.exec((await ask('d@example.test')).text)?.[1]
  const { body } = await call('POST', '/api/auth/sign-in/email-otp', {
    body: { email: 'd@example.test', otp: code },
  })
  await call('PATCH', '/v1/account', { token: body.token, body: { language: 'zh' } })
  const kept = await ask('d@example.test', 'en')
  assert.match(kept.subject, /是您的 Kete 验证码$/)
  assert.doesNotMatch(kept.text + kept.html, /sign-in code|anda/)
})

test('a code is still mailed when the account’s language cannot be read', async (t) => {
  const mailed: { subject: string }[] = []
  const { call, env } = world(t, {
    EMAIL: { send: async (m: { subject: string }) => void mailed.push(m) } as unknown as SendEmail,
    EMAIL_FROM: 'hello@example.test',
  })
  const { prepare } = env.DB
  env.DB.prepare = (sql: string) => {
    if (!sql.includes('JOIN user_settings')) return prepare.call(env.DB, sql)
    const broken = {
      bind: () => broken,
      first: async () => Promise.reject(new Error('D1 is away')),
    }
    return broken as unknown as D1PreparedStatement
  }
  await call('POST', '/api/auth/email-otp/send-verification-otp', {
    body: { email: 'e@example.test', type: 'sign-in' },
    headers: { 'x-kete-language': 'ms' },
  })
  assert.match(mailed[0]?.subject ?? '', /ialah kod Kete anda$/)
})

test('no token, a made-up token and a signed-out token are all refused', async (t) => {
  const { call, signIn } = world(t)
  assert.equal((await call('GET', '/v1/sync')).status, 401)
  assert.equal((await call('GET', '/v1/sync', { token: 'made-up' })).status, 401)
  const aina = await signIn()
  assert.equal(
    (await call('POST', '/api/auth/sign-out', { token: aina.token, body: {} })).status,
    200,
  )
  assert.equal((await call('GET', '/v1/sync', { token: aina.token })).status, 401)
})

test('a token with a forged signature is refused before the database', async () => {
  const ask = (value: string) =>
    bearerToken(new Request('https://x.test', { headers: { authorization: value } }), 'secret')
  assert.equal(await ask('Bearer abc.Zm9yZ2Vk'), null)
  assert.equal(await ask('Basic abc'), null)
  assert.equal(await ask('Bearer abc'), 'abc')
})

test('an invite: Pro to make one, seen before signing in, joined once, and revocable', async (t) => {
  const w = world(t)
  const aina = await w.signIn()
  const faiz = await w.signIn('faiz@example.test')
  await aina.mutate(put('vehicle', vehicle(aina.garage)))
  const invite = () => w.call('POST', `/v1/garages/${aina.garage}/invite`, { token: aina.token })
  assert.deepEqual([(await invite()).status, (await invite()).body.error], [402, 'pro_required'])

  makePro(w, aina.userId)
  const { body } = await invite()
  const code = body.url.split('/join/')[1]
  assert.equal((await invite()).body.url, body.url, 'the same link while it is open')
  assert.equal(
    (await w.call('POST', `/v1/garages/${aina.garage}/invite`, { token: faiz.token })).status,
    404,
  )

  assert.deepEqual((await w.call('GET', `/v1/invites/${code}`)).body, {
    garage_id: aina.garage,
    owner_name: 'aina',
    vehicles: 1,
    full: false,
  })
  await faiz.mutate(put('person', { ...faiz.person, budi: false, quota_ml: 600_000 }))
  const joined = await w.call('POST', `/v1/invites/${code}/accept`, { token: faiz.token })
  assert.deepEqual(joined.body, { garage_id: aina.garage })
  await w.call('POST', `/v1/invites/${code}/accept`, { token: faiz.token })

  const shared = (await faiz.sync(faiz.cursor)).body
  assert.equal(shared.garages.length, 2)
  assert.deepEqual(shared.full, [aina.garage])
  assert.equal(shared.rows.vehicle.length, 1)
  assert.equal(
    shared.rows.person.filter((p: { garage_id: string }) => p.garage_id === aina.garage).length,
    2,
  )
  const his = shared.rows.person.find(
    (p: { garage_id: string; user_id: string }) =>
      p.garage_id === aina.garage && p.user_id === faiz.userId,
  )
  assert.deepEqual([his.budi, his.quota_ml], [false, 600_000], 'the quota he set up comes along')
  // Faiz logs on her car.
  const car = shared.rows.vehicle[0]
  assert.equal((await faiz.mutate(put('entry', fill(car))))[0].ok, true)

  const out = await w.call('DELETE', `/v1/garages/${aina.garage}/members/${faiz.userId}`, {
    token: aina.token,
  })
  assert.equal(out.status, 200)
  assert.equal((await faiz.sync(shared.cursor)).body.garages.length, 1)
  assert.equal((await faiz.mutate(put('entry', fill(car))))[0].code, 'not_member')
  assert.equal((await w.call('GET', `/v1/invites/${code}`)).status, 404, 'the old link is dead')
  assert.equal((await aina.sync()).body.rows.entry.length, 1, 'what he logged stays')
  assert.equal(
    (
      await w.call('DELETE', `/v1/garages/${aina.garage}/members/${aina.userId}`, {
        token: aina.token,
      })
    ).status,
    400,
  )
})

test('files belong to a garage, are what they say they are, and stay private', async (t) => {
  const w = world(t)
  const aina = await w.signIn()
  const faiz = await w.signIn('faiz@example.test')
  const id = newId()
  const path = `/v1/media/${aina.garage}/${id}`
  assert.equal((await w.call('PUT', path, { token: aina.token, body: JPEG })).status, 200)
  const got = await w.call('GET', path, { token: aina.token })
  assert.deepEqual(new Uint8Array(got.body), JPEG)
  assert.equal(got.headers.get('content-type'), 'image/jpeg')
  assert.match(got.headers.get('cache-control') ?? '', /^private/)
  assert.equal((await w.call('GET', path, { token: faiz.token })).status, 404)
  assert.equal((await w.call('PUT', path, { token: faiz.token, body: JPEG })).status, 404)
  assert.equal(
    (await w.call('PUT', `/v1/media/${faiz.garage}/${id}`, { token: faiz.token, body: JPEG }))
      .status,
    409,
  )
  const html = new TextEncoder().encode('<script>alert(1)</script>')
  assert.equal(
    (await w.call('PUT', `/v1/media/${aina.garage}/${newId()}`, { token: aina.token, body: html }))
      .status,
    415,
  )
})

test('a scan is read, counted, and stops at the free limit; an unclear photo costs nothing', async (t) => {
  let answer =
    '```json\n{"kind":"pump","amount_rm":60,"litres":30.15,"price_per_litre_rm":1.99,"grade":"95"}\n```'
  const w = world(t, {
    AI: { run: async () => ({ choices: [{ message: { content: answer } }] }) } as unknown as Ai,
  })
  const aina = await w.signIn()
  const scan = () => w.call('POST', '/v1/scan', { token: aina.token, body: JPEG })
  const first = await scan()
  assert.equal(first.body.result.litres_ml, 30_150)
  assert.equal(first.body.result.adds_up, true)
  assert.deepEqual(first.body.scans, { used: 1, limit: FREE.scansPerMonth })

  answer = '{"kind":"unclear"}'
  assert.equal((await scan()).body.scans.used, 1)

  answer = '{"kind":"odometer","odometer_km":58630}'
  for (let i = 1; i < FREE.scansPerMonth; i += 1) await scan()
  const over = await scan()
  assert.deepEqual([over.status, over.body.error], [402, 'scan_limit'])
  makePro(w, aina.userId)
  assert.equal((await scan()).status, 200)
})

test('photos sent at once cannot share the last scan, and endless blank ones count', async (t) => {
  let answer = '{"kind":"odometer","odometer_km":58630}'
  let asked = 0
  const w = world(t, {
    AI: {
      run: async () => {
        asked += 1
        return { response: answer }
      },
    } as unknown as Ai,
  })
  const aina = await w.signIn()
  const scan = () => w.call('POST', '/v1/scan', { token: aina.token, body: JPEG })
  for (let i = 1; i < FREE.scansPerMonth; i += 1) await scan()
  asked = 0
  const together = await Promise.all([scan(), scan(), scan(), scan()])
  assert.deepEqual(together.map((r) => r.status).sort(), [200, 402, 402, 402])
  assert.equal(asked, 1)

  const mei = await w.signIn('mei@example.test')
  answer = '{"kind":"unclear"}'
  const blank = () => w.call('POST', '/v1/scan', { token: mei.token, body: JPEG })
  for (let i = 0; i < FREE_MISSES; i += 1) assert.equal((await blank()).body.scans.used, 0)
  assert.equal((await blank()).body.scans.used, 1)
})

test('Claude is asked through Anthropic alone, with the shared prompt cached and the date after it', async (t) => {
  const w = world(t, { OPENROUTER_API_KEY: 'key', OPENROUTER_MODEL: 'anthropic/claude-haiku-5.5' })
  const aina = await w.signIn()
  type Part = { text: string; cache_control?: unknown }
  let sent: { provider?: unknown; messages: { role: string; content: Part[] }[] } = { messages: [] }
  globalThis.fetch = async (_url, init) => {
    sent = JSON.parse(String(init?.body))
    return Response.json({ choices: [{ message: { content: '{"kind":"unclear"}' } }] })
  }
  assert.equal((await w.call('POST', '/v1/scan', { token: aina.token, body: JPEG })).status, 200)
  assert.deepEqual(sent.provider, { only: ['anthropic'], allow_fallbacks: false })
  assert.equal('temperature' in sent, false)
  assert.deepEqual(
    sent.messages.map((message) => message.role),
    ['system', 'user'],
  )
  const [system, user] = sent.messages.map((message) => message.content[0])
  assert.deepEqual(system?.cache_control, { type: 'ephemeral', ttl: '1h' })
  // Anything that changes from day to day or person to person would spoil the cache.
  const today = dateOf(Date.now())
  assert.equal(system?.text.includes(today), false)
  assert.equal(user?.text, `Today is ${today}.`)
})

test('when the first reader is down the second one answers, and a broken one is not a blank photo', async (t) => {
  const w = world(t, {
    OPENROUTER_API_KEY: 'key',
    AI: {
      run: async () => ({ response: { kind: 'odometer', odometer_km: 58_630 } }),
    } as unknown as Ai,
  })
  const aina = await w.signIn()
  globalThis.fetch = async () => new Response('busy', { status: 503 })
  const read = await w.call('POST', '/v1/scan', { token: aina.token, body: JPEG })
  assert.equal(read.body.result.odometer_km, 58_630)

  const down = world(t, {
    AI: { run: async () => Promise.reject(new Error('down')) } as unknown as Ai,
  })
  const mei = await down.signIn()
  const failed = await down.call('POST', '/v1/scan', { token: mei.token, body: JPEG })
  assert.deepEqual([failed.status, failed.body.error], [503, 'reader_unavailable'])
})

test('RevenueCat’s webhook needs its token, and an outage never takes Pro away', async (t) => {
  const w = world(t, { REVENUECAT_SECRET_KEY: 'sk', REVENUECAT_WEBHOOK_TOKEN: 'hook' })
  const aina = await w.signIn()
  let expires: string | null = new Date(Date.now() + 1e9).toISOString()
  let up = true
  globalThis.fetch = async () =>
    up
      ? Response.json({
          subscriber: {
            entitlements: { pro: { expires_date: expires, product_identifier: 'pro_yearly' } },
            subscriptions: { pro_yearly: { store: 'app_store', period_type: 'normal' } },
          },
        })
      : new Response('down', { status: 500 })
  const event = { event: { type: 'INITIAL_PURCHASE', app_user_id: aina.userId } }
  const hook = (authorization: string) =>
    w.call('POST', '/v1/revenuecat', { body: event, headers: { authorization } })
  assert.equal((await hook('wrong')).status, 401)
  assert.equal((await hook('hook')).status, 200)
  const account = () => w.call('GET', '/v1/account', { token: aina.token })
  assert.equal((await account()).body.pro, true)
  assert.equal((await account()).body.subscription.renews, true)

  // Bought once: Pro for good, and nothing to warn about when the account is deleted.
  const until = expires
  expires = null
  await hook('hook')
  assert.equal((await account()).body.pro, true)
  assert.equal((await account()).body.subscription.renews, false)
  expires = until

  up = false
  assert.equal((await hook('hook')).status, 503)
  assert.equal((await account()).body.pro, true)

  up = true
  expires = new Date(Date.now() - 3 * 86_400_000).toISOString()
  await hook('hook')
  assert.equal((await account()).body.pro, false)
})

test('deleting an account erases the garage, the files and the sign-in', async (t) => {
  const w = world(t)
  const aina = await w.signIn()
  const faiz = await w.signIn('faiz@example.test')
  makePro(w, faiz.userId)
  const link = (await w.call('POST', `/v1/garages/${faiz.garage}/invite`, { token: faiz.token }))
    .body.url
  await w.call('POST', `/v1/invites/${link.split('/join/')[1]}/accept`, { token: aina.token })
  const car = vehicle(aina.garage)
  await aina.mutate(put('vehicle', car), put('entry', fill(car)))
  await w.call('PUT', `/v1/media/${aina.garage}/${newId()}`, { token: aina.token, body: JPEG })
  assert.equal(w.files.size, 1)

  assert.equal((await w.call('DELETE', '/v1/account', { token: aina.token })).status, 200)
  assert.equal(w.files.size, 0)
  assert.equal((await w.call('GET', '/v1/sync', { token: aina.token })).status, 401)
  for (const [table, left] of [
    ['vehicle', 0],
    ['entry', 0],
    ['media', 0],
    ['garage', 1],
    ['user', 1],
  ] as const) {
    assert.equal(
      (w.app.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get() as { n: number }).n,
      left,
      table,
    )
  }
  const his = (await faiz.sync()).body
  assert.equal(his.garages[0].members.length, 1)
  assert.equal(his.rows.person.find((p: { name: string }) => p.name === 'aina')?.user_id, null)
})

test('places are found by square, wider when there are few, and by name', async (t) => {
  const w = world(t)
  const add = (id: string, lat: number, lon: number, name: string, kind = 'fuel') =>
    w.common
      .prepare(
        'INSERT INTO place (id, kind, name, lat, lon, cell, city, tags, seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)',
      )
      .run(id, kind, name, lat, lon, cellOf(lat, lon), 'Bangsar', '{"surau":true}')
  for (let i = 0; i < 7; i += 1) add(`n${i}`, 3.13 + i / 1000, 101.67, `Petronas ${i}`)
  add('far', 5.0, 102.0, 'Shell Gua Musang')
  add('wash', 3.13, 101.67, 'Kilat Autospa', 'wash')
  const near = await w.call('GET', `/v1/places/fuel/${cellOf(3.13, 101.67)}`)
  assert.equal(near.body.places.length, 7)
  assert.equal(near.body.reach, 1)
  assert.deepEqual(near.body.places[0].tags, { surau: true })
  assert.match(near.headers.get('cache-control') ?? '', /public/)
  assert.equal((await w.call('GET', `/v1/places/fuel/${cellOf(5.1, 102.1)}`)).body.reach, 8)
  assert.equal((await w.call('GET', '/v1/places/bank/1:1')).status, 404)
  assert.deepEqual((await w.call('GET', '/v1/places/fuel/9000:9000')).body.places, [])
  assert.equal((await w.call('GET', '/map/%E0%A4%A')).status, 404)
  assert.equal((await w.call('GET', '/v1/places?q=gua')).body.places[0].id, 'far')
  const found = async (q: string) =>
    (await w.call('GET', `/v1/places?q=${encodeURIComponent(q)}`)).body.places.length
  assert.equal(await found('petronas bangsar'), 7, 'a name and a town')
  assert.equal(await found('bangsar  PETRONAS 3'), 1, 'in any order')
  assert.equal(await found('petronas gua'), 0, 'every word has to be there')
  assert.equal(await found('petronas %'), 0, 'a wildcard is only a letter')
  assert.equal(await found('petronas '.repeat(20)), 7, 'however much is typed')
  assert.equal((await w.call('GET', '/v1/places?q=%25')).body.places.length, 0)
  assert.equal((await w.call('GET', "/v1/places?q=pet'ronas")).status, 200)
})

test('the week ahead comes from our own copy, for the nearest district', async (t) => {
  const w = world(t)
  const area = weatherAreas[0] as (typeof weatherAreas)[number]
  const today = dateOf(Date.now())
  const add = w.common.prepare(
    "INSERT INTO forecast VALUES (?, ?, 'storm', '[\"afternoon\"]', 24, 32)",
  )
  for (const date of [addDays(today, -1), today, addDays(today, 1)]) add.run(area.id, date)
  const { body, headers } = await w.call('GET', `/v1/weather/${cellOf(area.lat, area.lon)}`)
  assert.equal(body.area, area.name)
  assert.deepEqual(body.days, [
    { date: today, rain: 'storm', when: ['afternoon'], min: 24, max: 32 },
    { date: addDays(today, 1), rain: 'storm', when: ['afternoon'], min: 24, max: 32 },
  ])
  assert.match(headers.get('cache-control') ?? '', /max-age=3600/)
  assert.equal((await w.call('GET', '/v1/weather/0:0')).body.area, null)
})

test('rates and prices are public and cached; pages say what they must', async (t) => {
  const w = world(t)
  w.common
    .prepare('INSERT INTO fuel_price VALUES (?, 337, 199, 370, 422, 210, 422)')
    .run('2026-12-24')
  const { body, headers } = await w.call('GET', '/v1/reference')
  assert.equal(body.prices[0].ron95_budi, 199)
  assert.equal(body.reference.budi95.quota.at(-1).litres, 300)
  assert.match(headers.get('cache-control') ?? '', /public/)
  const text = async (path: string) => {
    const page = await w.call('GET', path)
    return {
      status: page.status,
      html: new TextDecoder().decode(page.body),
      csp: page.headers.get('content-security-policy'),
    }
  }
  const home = await text('/')
  assert.match(home.html, /not affiliated/)
  // The icon at the top of each page is a picture inside the page.
  assert.match(home.csp ?? '', /img-src 'self' data:/)
  // Older builds of the app ask for the documents here, and get them in the phone's language.
  for (const name of ['privacy', 'terms', 'delete-account'])
    for (const [asked, language] of [
      [null, 'en'],
      ['en-GB,ms;q=0.8', 'en'],
      ['ms-MY,en;q=0.8', 'ms'],
      ['zh-Hans-MY', 'zh'],
      ['ms;q=0.5,en;q=0.9', 'en'],
      ['id-ID,ms-MY;q=0.9', 'ms'],
    ] as const) {
      const led = documentPage(name, asked)
      assert.equal(led.status, 302)
      assert.equal(led.headers.get('location'), `https://kete.my/${language}/${name}/`)
    }
  assert.equal((await w.call('GET', '/privacy')).status, 302)
  const join = await text('/join/abcdefghij0123456789')
  assert.match(join.html, /kete:\/\/join\/abcdefghij0123456789/)
  assert.match(join.csp ?? '', /script-src 'nonce-/)
  assert.equal((await text('/join/%3Cscript%3E')).status, 404)
})

test('concurrent uploads cannot replace a paper under its immutable URL', async (t) => {
  const { signIn, call } = world(t)
  const { garage, token } = await signIn()
  const path = `/v1/media/${garage}/${newId()}`
  const send = async (body: Uint8Array) => (await call('PUT', path, { token, body })).status
  const other = Uint8Array.of(...JPEG, 9)
  const results = await Promise.all([send(JPEG), send(other)])
  const winner = results[0] === 200 ? JPEG : other
  assert.deepEqual(results.sort(), [200, 409])
  assert.equal(await send(winner), 200)
  assert.deepEqual(new Uint8Array((await call('GET', path, { token })).body), winner)
})

test('a failed account deletion leaves every file and the sign-in intact', async (t) => {
  const { signIn, app, call } = world(t)
  const { garage, token } = await signIn()
  const path = `/v1/media/${garage}/${newId()}`
  await call('PUT', path, { token, body: JPEG })
  app.exec("CREATE TRIGGER stop BEFORE DELETE ON user BEGIN SELECT RAISE(ABORT,'rollback'); END")
  await assert.rejects(call('DELETE', '/v1/account', { token }), /rollback/)
  assert.equal((await call('GET', path, { token })).status, 200)
  assert.equal(app.prepare('SELECT count(*) n FROM erase_garage').get()?.n, 0)
})

test('after account deletion the jobs Worker retries a failed R2 erase', async (t) => {
  const { signIn, app, call, env, files } = world(t)
  const { garage, token } = await signIn()
  const path = `/v1/media/${garage}/${newId()}`
  await call('PUT', path, { token, body: JPEG })
  const erase = env.MEDIA.delete
  env.MEDIA.delete = async () => {
    throw new Error('unavailable')
  }
  assert.equal((await call('DELETE', '/v1/account', { token })).status, 200)
  assert.equal((await call('GET', path, { token })).status, 401)
  assert.equal(files.size, 1)
  assert.equal(app.prepare('SELECT garage_id FROM erase_garage').get()?.garage_id, garage)
  env.MEDIA.delete = erase
  await cleanup(env, Date.now() + 86400000)
  assert.equal(files.size, 0)
  assert.equal(app.prepare('SELECT count(*) n FROM erase_garage').get()?.n, 0)
})

test('joining a Pro garage shares the allowance without buying Pro for my own', async (t) => {
  const w = world(t)
  const member = await w.signIn()
  const owner = await w.signIn('faiz@example.test')
  makePro(w, owner.userId)
  const link = (await w.call('POST', `/v1/garages/${owner.garage}/invite`, { token: owner.token }))
    .body.url
  await w.call('POST', `/v1/invites/${link.split('/join/')[1]}/accept`, { token: member.token })
  const account = async () => (await w.call('GET', '/v1/account', { token: member.token })).body
  const shared = await account()
  assert.equal(shared.pro, true)
  assert.equal(shared.personalPro, false)
  const pending = await w.call('POST', '/v1/account/purchased', { token: member.token, body: {} })
  assert.equal(pending.body.personalPro, false)
  makePro(w, member.userId)
  assert.equal((await account()).personalPro, true)
})
