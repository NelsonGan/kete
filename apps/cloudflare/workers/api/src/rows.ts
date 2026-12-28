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
 * Insert or replace a row, only if it stays inside its garage: its parents have
 * to be in the same one, and an id already used by another garage is left alone.
 * Zero changes means one of those was not so.
 */
export function upsert(
  db: D1Database,
  table: TableName,
  row: Rows[TableName],
  now: number,
): D1PreparedStatement {
  const fields = fieldsOf(table)
  const values = fields.map(([field, spec]) =>
    toSql(spec, (row as unknown as Record<string, unknown>)[field]),
  )
  const position = (field: string) => `?${fields.findIndex(([name]) => name === field) + 1}`
  const garage = position('garage_id')
  const stamp = `?${values.length + 1}`
  const parents = (PARENTS[table] ?? []).map(
    ({ field, table: parent }) =>
      `(${position(field)} IS NULL OR EXISTS (SELECT 1 FROM ${parent} WHERE id = ${position(field)} AND garage_id = ${garage}))`,
  )
  const columns = fields.map(([field]) => field)
  const sql = `
    INSERT INTO ${table} (${columns.join(', ')}, rev, updated_at)
    SELECT ${columns.map((c) => position(c)).join(', ')},
           (SELECT rev FROM garage WHERE id = ${garage}), ${stamp}
    WHERE ${['1 = 1', ...parents].join(' AND ')}
    ON CONFLICT (id) DO UPDATE SET
      ${columns
        .filter((c) => c !== 'id' && c !== 'garage_id')
        .map((c) => `${c} = excluded.${c}`)
        .join(', ')},
      rev = excluded.rev, updated_at = excluded.updated_at
    WHERE ${table}.garage_id = excluded.garage_id`
  return db.prepare(sql).bind(...values, now)
}

export function remove(
  db: D1Database,
  table: TableName,
  id: string,
  garageId: string,
): D1PreparedStatement[] {
  return [
    // Children go with their vehicle (ON DELETE CASCADE), and the phones do the
    // same when they see it go, so only the row itself needs a tombstone.
    db.prepare(`DELETE FROM ${table} WHERE id = ?1 AND garage_id = ?2`).bind(id, garageId),
    db
      .prepare(
        `INSERT INTO tombstone (garage_id, table_name, row_id, rev)
         VALUES (?1, ?2, ?3, (SELECT rev FROM garage WHERE id = ?1))
         ON CONFLICT (garage_id, table_name, row_id) DO UPDATE SET rev = excluded.rev`,
      )
      .bind(garageId, table, id),
  ]
}

/** Undo puts a deleted row back under its old id, so its tombstone has to go. */
export const revive = (db: D1Database, table: TableName, id: string, garageId: string) =>
  db
    .prepare('DELETE FROM tombstone WHERE garage_id = ?1 AND table_name = ?2 AND row_id = ?3')
    .bind(garageId, table, id)
