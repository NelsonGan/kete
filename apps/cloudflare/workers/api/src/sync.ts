import {
  FREE,
  type Gone,
  isId,
  type Mutation,
  type MutationResult,
  PRO,
  type Rows,
  type SyncResponse,
  type SyncRows,
  TABLE_NAMES,
  type TableName,
  validateRow,
} from '@kete/shared'
import { proUsers } from './billing.ts'
import type { Env } from './env.ts'
import { createGarage, type Membership, membershipSql, summaries } from './garages.ts'
import { HttpError } from './http.ts'
import { fromSql, remember, remove, revive, upsert } from './rows.ts'
import type { User } from './session.ts'

/**
 * Keeping phones and D1 the same.
 *
 * Each garage counts its changes. A phone says which count it has seen for each
 * garage and gets every row stamped later than that, plus what was deleted.
 * D1 runs a batch as one transaction, so the count and the rows always agree.
 */
type Cursor = Record<string, number>

export function readCursor(value: string | null): Cursor {
  if (!value) return {}
  try {
    const parsed: unknown = JSON.parse(atob(value))
    if (typeof parsed !== 'object' || parsed === null) return {}
    return Object.fromEntries(
      Object.entries(parsed).filter(
        ([id, rev]) => isId(id) && Number.isSafeInteger(rev) && (rev as number) >= 0,
      ),
    ) as Cursor
  } catch {
    // A cursor that makes no sense means "send me everything", which is always right.
    return {}
  }
}

const writeCursor = (cursor: Cursor) => btoa(JSON.stringify(cursor))

export async function pull(
  env: Env,
  user: User,
  known: readonly Membership[],
  cursor: Cursor,
): Promise<SyncResponse> {
  let memberships = known
  if (!memberships.some((m) => m.role === 'owner')) {
    await createGarage(env, user)
    const again = await env.DB.prepare(membershipSql('?1')).bind(user.id).all<Membership>()
    memberships = again.results
  }

  const statements: D1PreparedStatement[] = []
  for (const { garage_id: garage } of memberships) {
    const since = cursor[garage] ?? 0
    statements.push(env.DB.prepare('SELECT rev FROM garage WHERE id = ?1').bind(garage))
    for (const table of TABLE_NAMES) {
      statements.push(
        env.DB.prepare(`SELECT * FROM ${table} WHERE garage_id = ?1 AND rev > ?2`).bind(
          garage,
          since,
        ),
      )
    }
    statements.push(
      env.DB.prepare(
        'SELECT table_name, row_id FROM tombstone WHERE garage_id = ?1 AND rev > ?2',
      ).bind(garage, since),
    )
  }
  const [results, garages] = await Promise.all([
    env.DB.batch<Record<string, unknown>>(statements),
    summaries(env, memberships),
  ])

  const rows = Object.fromEntries(TABLE_NAMES.map((t) => [t, []])) as unknown as SyncRows
  const gone: Gone[] = []
  const full: string[] = []
  const next: Cursor = {}
  let at = 0
  for (const { garage_id: garage } of memberships) {
    const rev = results[at]?.results[0]?.rev
    at += 1
    next[garage] = typeof rev === 'number' ? rev : 0
    const isFull = cursor[garage] === undefined
    if (isFull) full.push(garage)
    for (const table of TABLE_NAMES) {
      const list = rows[table] as unknown[]
      for (const record of results[at]?.results ?? []) list.push(fromSql(table, record))
      at += 1
    }
    for (const record of isFull ? [] : (results[at]?.results ?? [])) {
      gone.push({
        table: record.table_name as TableName,
        id: record.row_id as string,
        garage_id: garage,
      })
    }
    at += 1
  }
  return { cursor: writeCursor(next), garages, rows, gone, full }
}

const MAX_OPS = 100

interface Prepared {
  op: string
  /** For a vehicle: how many its garage may have. */
  limit?: number
  garage: string
  statements: D1PreparedStatement[]
  /** Which of its statements has to have changed a row for the op to have worked. */
  proof: number | null
}

/**
 * Applies what a phone queued, in order, and answers each change on its own.
 *
 * One refused change never holds back the rest: a phone that has been offline
 * for a week must not lose thirty fills because the first vehicle was over the
 * free limit. A change that was made already is only answered: see `applied`.
 */
export async function mutate(
  env: Env,
  memberships: readonly Membership[],
  input: unknown,
): Promise<MutationResult[]> {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_OPS) {
    throw new HttpError(400, 'bad_ops')
  }
  const garages = new Map(memberships.map((m) => [m.garage_id, m]))
  const limitOf = vehicleLimits(env, memberships)
  const before = await appliedBefore(
    env,
    [...garages.keys()],
    input.map((raw) => String((raw as { op?: unknown } | null)?.op ?? '').slice(0, 64)),
  )
  const now = Date.now()
  const results = new Map<string, MutationResult>()
  const prepared: Prepared[] = []
  const order: string[] = []

  for (const raw of input as Partial<Mutation & { put: unknown; del: unknown }>[]) {
    const op = typeof raw?.op === 'string' ? raw.op.slice(0, 64) : ''
    order.push(op)
    if (before.has(op)) {
      results.set(op, { op, ok: true })
      continue
    }
    const refuse = (code: 'invalid' | 'not_member', field?: string) =>
      results.set(op, { op, ok: false, code, ...(field ? { field } : {}) })
    const table = raw?.table as TableName
    if (!op || !TABLE_NAMES.includes(table)) {
      refuse('invalid', 'table')
      continue
    }
    if (raw.del !== undefined) {
      const target = raw.del as { id?: unknown; garage_id?: unknown }
      if (!isId(target?.id) || !isId(target?.garage_id)) {
        refuse('invalid', 'id')
        continue
      }
      if (!garages.has(target.garage_id)) {
        refuse('not_member')
        continue
      }
      prepared.push({
        op,
        garage: target.garage_id,
        statements: [
          ...remove(env.DB, table, target.id, target.garage_id),
          remember(env.DB, op, target.garage_id, now, null),
        ],
        proof: null,
      })
      continue
    }
    const checked = validateRow(table, raw.put)
    if (!checked.ok) {
      refuse('invalid', checked.field)
      continue
    }
    const row = checked.row as Rows[TableName]
    if (!garages.has(row.garage_id)) {
      refuse('not_member')
      continue
    }
    const limit = table === 'vehicle' ? await limitOf(row.garage_id) : undefined
    if (table === 'person') await keepAccountLink(env, row as Rows['person'])
    prepared.push({
      op,
      garage: row.garage_id,
      limit,
      statements: [
        upsert(env.DB, table, row, now, limit),
        revive(env.DB, table, row.id, row.garage_id),
        remember(env.DB, op, row.garage_id, now, { table, id: row.id }),
      ],
      proof: 0,
    })
  }

  if (prepared.length) {
    const touched = [...new Set(prepared.map((p) => p.garage))]
    const batch = [
      ...touched.map((id) =>
        env.DB.prepare('UPDATE garage SET rev = rev + 1 WHERE id = ?1').bind(id),
      ),
      ...prepared.flatMap((p) => p.statements),
    ]
    const outcome = await env.DB.batch(batch)
    let at = touched.length
    for (const { op, garage, limit, statements, proof } of prepared) {
      const worked = proof === null || (outcome[at + proof]?.meta.changes ?? 0) > 0
      const full = !worked && limit !== undefined && (await inUse(env, garage)) >= limit
      const code = full ? 'vehicle_limit' : 'missing_parent'
      results.set(op, worked ? { op, ok: true } : { op, ok: false, code })
      at += statements.length
    }
  }
  return order.map((op) => results.get(op) ?? { op, ok: false, code: 'invalid' })
}

/** Which account a driver is belongs to the server. A phone cannot reassign it. */
async function keepAccountLink(env: Env, person: Rows['person']): Promise<void> {
  const existing = await env.DB.prepare(
    'SELECT user_id FROM person WHERE id = ?1 AND garage_id = ?2',
  )
    .bind(person.id, person.garage_id)
    .first<{ user_id: string | null }>()
  person.user_id = existing?.user_id ?? null
}

/**
 * How many vehicles each garage may have in use, asked for once per request. The
 * write itself does the counting (`upsert`).
 *
 * Only a vehicle becoming active is refused. When Pro lapses, everything already
 * there stays, and can still be logged: a driver's history is never held back.
 */
function vehicleLimits(env: Env, memberships: readonly Membership[]) {
  let pro: Promise<Set<string>> | null = null
  return async (garage: string): Promise<number> => {
    pro ??= proUsers(
      env,
      memberships.map((m) => m.owner_id),
    )
    const owner = memberships.find((m) => m.garage_id === garage)?.owner_id
    return (owner && (await pro).has(owner) ? PRO : FREE).vehicles
  }
}

async function inUse(env: Env, garage: string): Promise<number> {
  const row = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM vehicle WHERE garage_id = ?1 AND archived_at IS NULL',
  )
    .bind(garage)
    .first<{ n: number }>()
  return row?.n ?? 0
}

/** The changes in a request that were made already, by an earlier try at sending it. */
async function appliedBefore(
  env: Env,
  garages: readonly string[],
  ops: readonly string[],
): Promise<Set<string>> {
  const { results } = await env.DB.prepare(
    `SELECT op FROM applied WHERE garage_id IN (SELECT value FROM json_each(?1))
       AND op IN (SELECT value FROM json_each(?2))`,
  )
    .bind(JSON.stringify(garages), JSON.stringify(ops))
    .all<{ op: string }>()
  return new Set(results.map((r) => r.op))
}
