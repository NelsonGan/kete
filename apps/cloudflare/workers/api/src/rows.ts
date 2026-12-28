import { type FieldSpec, type Rows, SPECS, type StampedRow, type TableName } from '@kete/shared'

/**
 * Synced rows to and from SQL, built from the shared specs.
 *
 * Table and column names only ever come from `SPECS`, never from a request, so
 * nothing a client sends reaches the text of a statement.
 */
const fieldsOf = (table: TableName) => Object.entries(SPECS[table]) as [string, FieldSpec][]

type SqlValue = string | number | null

function toSql(spec: FieldSpec, value: unknown): SqlValue {
  if (value === null || value === undefined) return null
  if (spec.t === 'bool') return value ? 1 : 0
  if (spec.t === 'json') return JSON.stringify(value)
  return value as SqlValue
}

export function fromSql<T extends TableName>(
  table: T,
  record: Record<string, unknown>,
): StampedRow<T> {
  const row: Record<string, unknown> = { rev: record.rev, updated_at: record.updated_at }
  for (const [field, spec] of fieldsOf(table)) {
    const value = record[field]
    if (value === null || value === undefined) row[field] = null
    else if (spec.t === 'bool') row[field] = value === 1
    else if (spec.t === 'json') row[field] = JSON.parse(String(value))
    else row[field] = value
  }
  return row as unknown as StampedRow<T>
}

/** Rows of a table that must exist, in the same garage, before this one can. */
const PARENTS: Partial<Record<TableName, { field: string; table: TableName }[]>> = {
  vehicle: [{ field: 'person_id', table: 'person' }],
  entry: [
    { field: 'vehicle_id', table: 'vehicle' },
    { field: 'person_id', table: 'person' },
  ],
  reminder: [{ field: 'vehicle_id', table: 'vehicle' }],
  document: [
    { field: 'vehicle_id', table: 'vehicle' },
    { field: 'person_id', table: 'person' },
    { field: 'entry_id', table: 'entry' },
  ],
  trip: [{ field: 'vehicle_id', table: 'vehicle' }],
}

/**
 * Check and write the same candidate, in the same D1 batch. Checking it again
 * after the batch could blame a full garage for a different refusal.
 */
export function upsert(
  db: D1Database,
  table: TableName,
  row: Rows[TableName],
  now: number,
  edit: {
    op: string
    baseRev?: number
    fields: Set<string>
    undo: boolean
    partial: boolean
    restoreNew: boolean
  },
  /** How many vehicles this garage may have in use. */
  limit?: number,
): D1PreparedStatement[] {
  const fields = fieldsOf(table)
  const values = fields.map(([field, spec]) =>
    toSql(spec, (row as unknown as Record<string, unknown>)[field]),
  )
  const position = (field: string) => `?${fields.findIndex(([name]) => name === field) + 1}`
  const garage = position('garage_id')
  const id = position('id')
  const stamp = `?${values.length + 1}`
  const base = `?${values.length + 2}`
  const op = `?${values.length + 3}`
  const columns = fields.map(([field]) => field)
  const parents = PARENTS[table] ?? []
  const gone = `EXISTS (SELECT 1 FROM tombstone WHERE garage_id = ${garage}
    AND table_name = '${table}' AND row_id = ${id})`
  const reasons = [
    `WHEN EXISTS (SELECT 1 FROM applied WHERE garage_id = ${garage} AND op = ${op}) THEN 'applied'`,
    `WHEN EXISTS (SELECT 1 FROM ${table} WHERE id = ${id} AND garage_id <> ${garage}) THEN 'missing_parent'`,
    ...(edit.undo
      ? [
          "WHEN c.prior IS NOT NULL THEN 'applied'",
          // A cancelled delete of a new offline fill can precede both its insert and its tombstone.
          ...(edit.restoreNew ? [] : [`WHEN NOT ${gone} THEN 'conflict'`]),
        ]
      : [
          `WHEN ${gone} THEN 'conflict'`,
          `WHEN ${base} IS NOT NULL AND COALESCE(c.prior, 0) ${edit.partial ? '<' : '<>'} ${base} THEN 'conflict'`,
        ]),
    ...parents.map(
      ({ field, table: parent }) =>
        `WHEN c.${field} IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ${parent}
        WHERE id = c.${field} AND garage_id = ${garage}) THEN 'missing_parent'`,
    ),
  ]
  if (table === 'vehicle' && limit !== undefined) {
    reasons.push(`WHEN c.archived_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM vehicle WHERE id = ${id} AND garage_id = ${garage} AND archived_at IS NULL)
      AND (SELECT COUNT(*) FROM vehicle WHERE garage_id = ${garage} AND archived_at IS NULL) >= ${Math.trunc(limit)}
      THEN 'vehicle_limit'`)
  }

  // Merge inside the transaction. Parent checks and the vehicle count must see
  // the merged values, even if another phone wrote after this request started.
  const merged = fields.map(([field]) => {
    let value = position(field)
    const parent = parents.find((p) => p.field === field)
    if (parent && (field === 'person_id' || field === 'entry_id')) {
      value = `CASE WHEN EXISTS (SELECT 1 FROM tombstone WHERE garage_id = ${garage}
        AND table_name = '${parent.table}' AND row_id = ${value}) THEN NULL ELSE ${value} END`
    }
    if (!edit.fields.has(field) || field === 'user_id') {
      value = `CASE WHEN old.id IS NULL THEN ${value} ELSE old.${field} END`
    }
    return `${value} AS ${field}`
  })
  const candidate = `
    WITH candidate AS (
      SELECT ${merged.join(', ')}, old.rev AS prior FROM (SELECT 1)
      LEFT JOIN ${table} old ON old.id = ${id} AND old.garage_id = ${garage}
    ), checked AS (
      SELECT c.*, CASE ${reasons.join(' ')} END AS reason FROM candidate c
    )`
  const sql = `${candidate}
    INSERT INTO ${table} (${columns.join(', ')}, rev, updated_at)
    SELECT ${columns.join(', ')}, (SELECT rev FROM garage WHERE id = ${garage}), ${stamp}
    FROM checked WHERE reason IS NULL
    ON CONFLICT (id) DO UPDATE SET
      ${columns
        .filter((c) => c !== 'id' && c !== 'garage_id' && c !== 'user_id')
        .map((c) => `${c} = excluded.${c}`)
        .join(', ')},
      rev = excluded.rev, updated_at = excluded.updated_at
    WHERE ${table}.garage_id = excluded.garage_id`
  const args = [...values, now, edit.baseRev ?? null, edit.op]
  return [
    // Save a definitive refusal before the insert. The same receipt guard
    // then covers both this request and any later copy of it.
    db
      .prepare(`${candidate}
      INSERT INTO applied (garage_id, op, at, rev, changed, refused)
      SELECT ${garage}, ${op}, ${stamp}, (SELECT rev FROM garage WHERE id = ${garage}), 0, reason
      FROM checked WHERE reason IS NOT NULL AND reason <> 'applied'`)
      .bind(...args),
    db.prepare(sql).bind(...args),
    // The receipt may be a retry. Return the row only while still at its revision.
    db
      .prepare(`SELECT * FROM ${table} WHERE id = ?1 AND garage_id = ?2`)
      .bind(row.id, row.garage_id),
  ]
}

/** What only points at a row, and stays when it goes. */
const MENTIONS: Partial<Record<TableName, { table: TableName; field: string }[]>> = {
  person: [
    { table: 'vehicle', field: 'person_id' },
    { table: 'entry', field: 'person_id' },
    { table: 'document', field: 'person_id' },
  ],
  entry: [{ table: 'document', field: 'entry_id' }],
}
const CHILDREN = ['entry', 'reminder', 'document', 'trip'] as const

export function remove(
  db: D1Database,
  table: TableName,
  id: string,
  garageId: string,
  op: string,
): D1PreparedStatement[] {
  const fresh = 'NOT EXISTS (SELECT 1 FROM applied WHERE garage_id = ?1 AND op = ?3)'
  return [
    // The database would clear these by itself, and no other phone would hear of it.
    ...(MENTIONS[table] ?? []).map(({ table: other, field }) =>
      db
        .prepare(
          `UPDATE ${other} SET ${field} = NULL, rev = (SELECT rev FROM garage WHERE id = ?1)
           WHERE ${field} = ?2 AND garage_id = ?1 AND ${fresh}`,
        )
        .bind(garageId, id, op),
    ),
    // Children go with their vehicle (ON DELETE CASCADE). Each is said to be gone
    // too: a phone that puts the vehicle back never hears that the vehicle went.
    ...(table === 'vehicle' ? CHILDREN : []).map((child) =>
      db
        .prepare(
          `INSERT INTO tombstone (garage_id, table_name, row_id, rev)
           SELECT garage_id, '${child}', id, (SELECT rev FROM garage WHERE id = ?1) FROM ${child}
           WHERE vehicle_id = ?2 AND garage_id = ?1 AND ${fresh}
           ON CONFLICT (garage_id, table_name, row_id) DO UPDATE SET rev = excluded.rev`,
        )
        .bind(garageId, id, op),
    ),
    db
      .prepare(`DELETE FROM ${table} WHERE id = ?2 AND garage_id = ?1 AND ${fresh}`)
      .bind(garageId, id, op),
    db
      .prepare(
        `INSERT INTO tombstone (garage_id, table_name, row_id, rev)
         SELECT ?1, ?2, ?4, (SELECT rev FROM garage WHERE id = ?1) WHERE ${fresh}
         ON CONFLICT (garage_id, table_name, row_id) DO UPDATE SET rev = excluded.rev`,
      )
      .bind(garageId, table, op, id),
  ]
}

/**
 * Undo puts a deleted row back under its old id, so its tombstone has to go. Run
 * after the row is written, and only if it was: a refused one is still gone.
 */
export const revive = (db: D1Database, table: TableName, id: string, garageId: string) =>
  db
    .prepare(
      `DELETE FROM tombstone WHERE garage_id = ?1 AND table_name = ?2 AND row_id = ?3
       AND EXISTS (SELECT 1 FROM ${table} WHERE id = ?3 AND garage_id = ?1)`,
    )
    .bind(garageId, table, id)

/**
 * Remembers that a change was made, so the same one sent again is answered and not
 * made twice. Keep the id until its garage goes. A late retry and a new edit
 * from the same revision are otherwise indistinguishable.
 */
export function remember(
  db: D1Database,
  op: string,
  garageId: string,
  now: number,
  written: { table: TableName; id: string; undo: boolean } | 'delete' | 'cancel',
): D1PreparedStatement {
  // A no-op Undo acknowledges the live row's revision, which can be older
  // than the garage counter. The phone may edit it again before pulling.
  const put = typeof written === 'object'
  const changed = put
    ? 'rev = (SELECT rev FROM garage WHERE id = ?1)'
    : Number(written === 'delete')
  const source = put
    ? `FROM ${written.table} WHERE id = ?4 AND garage_id = ?1
         ${written.undo ? '' : 'AND rev = (SELECT rev FROM garage WHERE id = ?1)'}`
    : 'FROM garage WHERE id = ?1'
  return db
    .prepare(
      `INSERT INTO applied (garage_id, op, at, rev, changed)
       SELECT ?1, ?2, ?3, rev, ${changed} ${source}
       ON CONFLICT (garage_id, op) DO NOTHING`,
    )
    .bind(garageId, op, now, ...(put ? [written.id] : []))
}
