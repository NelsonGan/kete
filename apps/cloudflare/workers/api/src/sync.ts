import {
  FREE,
  type Gone,
  isId,
  type Mutation,
  type MutationError,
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
  return { cursor: writeCursor(next), through: next, garages, rows, gone, full }
}

const MAX_OPS = 100

interface Prepared {
  op: string
  garage: string
  statements: D1PreparedStatement[]
  put?: TableName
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
  let asked: Promise<Set<string>> | null = null
  /** Which owners have Pro, asked once and only when a change depends on it. */
  const pro = () => {
    asked ??= proUsers(
      env,
      memberships.map((m) => m.owner_id),
    )
    return asked
  }
  const limitOf = vehicleLimits(memberships, pro)
  const now = Date.now()
  const results = new Map<string, MutationResult>()
  const prepared: Prepared[] = []
  const order: string[] = []

  for (const raw of input as Partial<Mutation & { put: unknown; del: unknown }>[]) {
    const op = typeof raw?.op === 'string' ? raw.op.slice(0, 64) : ''
    order.push(op)
    const refuse = (code: 'invalid' | 'not_member', field?: string) =>
      results.set(op, { op, ok: false, code, ...(field ? { field } : {}) })
    const table = raw?.table as TableName
    if (!op || !TABLE_NAMES.includes(table)) {
      refuse('invalid', 'table')
      continue
    }
    if (raw.baseRev !== undefined && (!Number.isSafeInteger(raw.baseRev) || raw.baseRev < 0)) {
      refuse('invalid', 'baseRev')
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
          ...remove(env.DB, table, target.id, target.garage_id, op),
          remember(env.DB, op, target.garage_id, now, 'delete'),
        ],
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
    // An account link is assigned only by the server, when joining.
    if (table === 'person') (row as Rows['person']).user_id = null
    const supplied = Object.keys(raw.put as object)
    const mask = 'fields' in raw ? raw.fields : undefined
    if (mask !== undefined && !Array.isArray(mask)) {
      refuse('invalid', 'fields')
      continue
    }
    const fields = new Set(supplied.filter((key) => !mask || mask.includes(key)))
    // The kind determines the schema of the detail.
    if (table === 'entry' && (fields.has('kind') || fields.has('detail'))) {
      fields.add('kind')
      fields.add('detail')
    }
    const undo = 'undo' in raw && raw.undo === true
    const cancel = undo && 'cancelDelete' in raw ? raw.cancelDelete : undefined
    if (cancel !== undefined && (!isId(cancel) || cancel === op)) {
      refuse('invalid', 'cancelDelete')
      continue
    }
    /** Deleted and put back before this server heard of it at all. */
    const restoreNew = !!cancel && raw.baseRev === 0
    // A look is Pro, for anybody in a garage that has it. Without, it can only be taken off,
    // and the rest of the change is still made. A new row takes every value it came with,
    // listed as a change or not. Undo puts back a vehicle that was deleted here, as it was.
    if (table === 'vehicle' && (!undo || restoreNew)) {
      const vehicle = row as Rows['vehicle']
      if (vehicle.custom && (await pro()).size === 0) {
        vehicle.custom = null
        fields.delete('custom')
      }
    }
    prepared.push({
      op,
      garage: row.garage_id,
      statements: [
        ...upsert(
          env.DB,
          table,
          row,
          now,
          {
            op,
            baseRev: raw.baseRev,
            fields,
            undo,
            partial: !!mask,
            restoreNew,
          },
          limit,
        ),
        ...(undo ? [revive(env.DB, table, row.id, row.garage_id)] : []),
        remember(env.DB, op, row.garage_id, now, { table, id: row.id, undo }),
        // If the delete never arrived, its late delivery must leave the live row alone.
        ...(cancel ? [remember(env.DB, cancel, row.garage_id, now, 'cancel')] : []),
      ],
      put: table,
    })
  }

  if (prepared.length) {
    // A delete may also stamp another row when it clears a reference. Give
    // each operation its own revision so that cannot pass for the next put.
    const batch = prepared.flatMap(({ garage, statements, op }) => [
      env.DB.prepare(`UPDATE garage SET rev = rev + 1 WHERE id = ?1
        AND NOT EXISTS (SELECT 1 FROM applied WHERE garage_id = ?1 AND op = ?2)`).bind(garage, op),
      ...statements,
    ])
    // One read in the write transaction covers both new operations and retries,
    // including a second request racing the original one.
    batch.push(
      env.DB.prepare(
        // Between the revision migration and the Worker deploy an older
        // Worker could still write a zero. Only a pull can confirm those rows.
        `SELECT a.garage_id, a.op, a.refused, COALESCE(NULLIF(a.rev, 0), g.rev) AS rev,
          a.changed AND a.rev > 0 AS changed
         FROM applied a JOIN garage g ON g.id = a.garage_id
         WHERE a.garage_id IN (SELECT value FROM json_each(?1))
           AND a.op IN (SELECT value FROM json_each(?2))`,
      ).bind(JSON.stringify([...garages.keys()]), JSON.stringify(order)),
    )
    const outcome = await env.DB.batch<{
      refused: MutationError | null
      garage_id: string
      op: string
      rev: number
      changed: number
    }>(batch)
    const receipts = new Map(outcome.pop()?.results.map((r) => [`${r.garage_id}:${r.op}`, r]))
    let at = 0
    for (const { op, garage, statements, put } of prepared) {
      at += 1
      const receipt = receipts.get(`${garage}:${op}`)
      if (!receipt) throw new Error('Missing operation receipt')
      if (receipt.refused) results.set(op, { op, ok: false, code: receipt.refused })
      else {
        const { rev, changed } = receipt
        const result: MutationResult = { op, ok: true, rev, changed: !!changed }
        if (put && changed) {
          const record = outcome[at + 2]?.results[0]
          if (record?.rev === rev) {
            const { rev: _rev, updated_at: _at, ...row } = fromSql(put, record)
            result.row = row as Rows[TableName]
          }
        }
        results.set(op, result)
      }
      at += statements.length
    }
  }
  return order.map((op) => results.get(op) ?? { op, ok: false, code: 'invalid' })
}

/**
 * How many vehicles each garage may have in use, asked for once per request. The
 * write itself does the counting (`upsert`).
 *
 * Only a vehicle becoming active is refused. When Pro lapses, everything already
 * there stays, and can still be logged: a driver's history is never held back.
 */
function vehicleLimits(memberships: readonly Membership[], pro: () => Promise<Set<string>>) {
  return async (garage: string): Promise<number> => {
    const owner = memberships.find((m) => m.garage_id === garage)?.owner_id
    return (owner && (await pro()).has(owner) ? PRO : FREE).vehicles
  }
}
