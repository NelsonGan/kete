import { readdirSync, readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import type { TestContext } from 'node:test'
import { newId, type Rows } from '@kete/shared'
import type { Env } from '../src/env.ts'
import { HttpError } from '../src/http.ts'
import { handle } from '../src/index.ts'

const D1 = new URL('../../../d1/', import.meta.url)

/** The real schema in SQLite, answering the D1 calls the Worker makes. */
function d1(db: DatabaseSync) {
  const prepare = (sql: string) => {
    // D1 takes `?1`; node:sqlite wants those named. Better Auth writes plain `?`.
    const numbered = /\?\d/.test(sql)
    const statement = db.prepare(numbered ? sql.replace(/\?(\d+)/g, ':p$1') : sql)
    statement.setAllowUnknownNamedParameters(true)
    let values: SQLInputValue[] = []
    const args = (): [Record<string, SQLInputValue>] | SQLInputValue[] =>
      numbered ? [Object.fromEntries(values.map((v, i) => [`p${i + 1}`, v]))] : values
    const run = () => {
      const reads = statement.columns().length > 0
      const before = db.prepare('SELECT total_changes() AS n').get() as { n: number }
      // node:sqlite's overloads split on the first argument, so it is given one list.
      const list = args() as SQLInputValue[]
      const results = reads ? statement.all(...list) : []
      if (!reads) statement.run(...list)
      const after = db.prepare('SELECT changes() AS n, total_changes() AS t').get() as {
        n: number
        t: number
      }
      return { results, success: true, meta: { changes: after.t > before.n ? after.n : 0 } }
    }
    const self = {
      bind(...next: unknown[]) {
        values = next.map((v) => (typeof v === 'boolean' ? Number(v) : v)) as SQLInputValue[]
        return self
      },
      run: async () => run(),
      all: async () => run(),
      first: async () => run().results[0] ?? null,
      execute: run,
    }
    return self
  }
  return {
    prepare,
    async batch(statements: { execute(): unknown }[]) {
      db.exec('BEGIN')
      try {
        const results = statements.map((s) => s.execute())
        db.exec('COMMIT')
        return results
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    exec: async () => ({ count: 0, duration: 0 }),
  }
}

export function openDatabases(t: TestContext) {
  const app = new DatabaseSync(':memory:')
  const migrations = new URL('app/migrations/', D1)
  for (const file of readdirSync(migrations).sort()) {
    app.exec(readFileSync(new URL(file, migrations), 'utf8'))
  }
  app.exec('PRAGMA foreign_keys = ON')
  const common = new DatabaseSync(':memory:')
  common.exec(readFileSync(new URL('common/schema.sql', D1), 'utf8'))
  t.after(() => {
    app.close()
    common.close()
  })
  return { app, common }
}

export const REVIEWER = 'aina@example.test'

export function world(t: TestContext, overrides: Partial<Env> = {}) {
  const { app, common } = openDatabases(t)
  const files = new Map<string, { bytes: Uint8Array; type?: string }>()
  const waiting: Promise<unknown>[] = []
  const env = {
    DB: d1(app),
    COMMON: d1(common),
    MEDIA: {
      async put(
        key: string,
        bytes: Uint8Array,
        o?: { onlyIf?: Headers; httpMetadata?: { contentType?: string } },
      ) {
        if (o?.onlyIf?.get('If-None-Match') === '*' && files.has(key)) return null
        files.set(key, { bytes, type: o?.httpMetadata?.contentType })
        return { key }
      },
      async get(key: string) {
        const file = files.get(key)
        return file
          ? {
              body: file.bytes,
              arrayBuffer: async () => file.bytes.slice().buffer,
              httpMetadata: { contentType: file.type },
            }
          : null
      },
      async delete(keys: string[]) {
        for (const key of keys) files.delete(key)
      },
      async list({ prefix }: { prefix: string }) {
        const objects = [...files.keys()]
          .filter((k) => k.startsWith(prefix))
          .map((key) => ({ key }))
        return { objects, truncated: false }
      },
    },
    PUBLIC_URL: 'https://api.example.test',
    BETTER_AUTH_SECRET: 'a-test-secret-that-is-long-enough-to-use',
    APPLE_APP_BUNDLE_IDENTIFIER: 'com.example.app',
    APPLE_CLIENT_IDS: 'com.example.app',
    REVIEW_ACCOUNTS: `${REVIEWER}, faiz@example.test, mei@example.test`,
    REVIEW_CODE: '482913',
    WORKERS_AI_MODEL: 'test-model',
    ...overrides,
  } as unknown as Env
  const ctx = {
    waitUntil: (p: Promise<unknown>) => void waiting.push(p),
    passThroughOnException() {},
  } as unknown as ExecutionContext

  async function call(
    method: string,
    path: string,
    options: { token?: string; body?: unknown; headers?: Record<string, string> } = {},
  ) {
    const raw = options.body instanceof Uint8Array
    const request = new Request(`https://api.example.test${path}`, {
      method,
      headers: {
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
        ...(options.body && !raw ? { 'content-type': 'application/json' } : {}),
        'cf-connecting-ip': '203.0.113.7',
        ...options.headers,
      },
      body:
        options.body === undefined
          ? undefined
          : raw
            ? (options.body as BodyInit)
            : JSON.stringify(options.body),
    })
    let response: Response
    try {
      response = await handle(request, env, ctx)
    } catch (error) {
      if (!(error instanceof HttpError)) throw error
      response = error.toResponse()
    }
    const type = response.headers.get('content-type') ?? ''
    // biome-ignore lint/suspicious/noExplicitAny: tests read whatever shape the route answers
    const body: any = type.includes('json') ? await response.json() : await response.arrayBuffer()
    return { status: response.status, body, headers: response.headers }
  }

  /** Signs in the way the app does: ask for a code, enter it, keep the token. */
  async function signIn(email = REVIEWER) {
    const sent = await call('POST', '/api/auth/email-otp/send-verification-otp', {
      body: { email, type: 'sign-in' },
    })
    if (sent.status !== 200) throw new Error(`code: ${sent.status} ${JSON.stringify(sent.body)}`)
    const entered = await call('POST', '/api/auth/sign-in/email-otp', {
      body: { email, otp: '482913' },
    })
    if (entered.status !== 200)
      throw new Error(`sign-in: ${entered.status} ${JSON.stringify(entered.body)}`)
    const token = entered.body.token as string
    const first = await call('GET', '/v1/sync', { token })
    const garage = first.body.garages[0].id as string
    return {
      token,
      garage,
      userId: entered.body.user.id as string,
      cursor: first.body.cursor as string,
      person: first.body.rows.person[0] as Rows['person'],
      sync: (cursor?: string) =>
        call('GET', `/v1/sync${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, { token }),
      mutate: async (...ops: unknown[]) => {
        const result = await call('POST', '/v1/mutate', { token, body: { ops } })
        return result.body.results ?? result
      },
    }
  }
  const settle = () => Promise.all(waiting.splice(0))
  return { env, app, common, files, call, signIn, settle }
}

export const vehicle = (garage: string, extra: Partial<Rows['vehicle']> = {}): Rows['vehicle'] => ({
  id: newId(),
  garage_id: garage,
  kind: 'car',
  power: 'petrol',
  plate: 'VJY 4827',
  ev_plate: false,
  name: 'Myvi',
  make: 'Perodua',
  model: 'Myvi',
  year: 2023,
  catalogue_id: 'perodua-myvi-1.5-2017',
  body: 'hatch',
  cc: 1496,
  motor_kw: null,
  tank_ml: 36_000,
  battery_wh: null,
  grade: '95',
  look: 'perodua-myvi-3',
  paint: '#F4F4F2',
  custom: null,
  face: 'kuning',
  region: 'peninsular',
  saloon: null,
  start_km: 58_162,
  start_at: Date.UTC(2026, 11, 23),
  daily_km: null,
  charges_at: null,
  road_tax_until: '2027-03-08',
  insurance_until: '2027-03-08',
  insurer: null,
  ncd_percent: 38.33,
  claim_sen: null,
  person_id: null,
  sort: 0,
  archived_at: null,
  ...extra,
})

export const fill = (v: Rows['vehicle'], extra: Partial<Rows['entry']> = {}): Rows['entry'] =>
  ({
    id: newId(),
    garage_id: v.garage_id,
    vehicle_id: v.id,
    kind: 'fuel',
    at: Date.UTC(2026, 11, 28, 1, 41),
    odo_km: 58_630,
    odo_source: 'typed',
    amount_sen: 6_000,
    place_id: null,
    place_name: 'Petronas Jalan Maarof',
    place_brand: 'petronas',
    lat: 3.13,
    lon: 101.67,
    person_id: null,
    note: null,
    media: [],
    detail: {
      litres_ml: 30_150,
      grade: '95',
      budi_ml: 30_150,
      price_sen: 199,
      market_sen: 337,
      full: true,
    },
    ...extra,
  }) as Rows['entry']

let count = 0
export const put = (table: string, row: unknown) => ({ op: `op-${++count}`, table, put: row })
export const del = (table: string, id: string, garage_id: string) => ({
  op: `op-${++count}`,
  table,
  del: { id, garage_id },
})
