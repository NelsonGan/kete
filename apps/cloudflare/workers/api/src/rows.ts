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
  /** How many vehicles this garage may have in use. */
  limit?: number,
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
  if (table === 'vehicle' && limit !== undefined) {
    // Counted here, in the write, so two sent at once cannot both take the last
    // place. One already in use, or being put away, is never refused.
    const id = position('id')
    parents.push(
      `(${position('archived_at')} IS NOT NULL
        OR EXISTS (SELECT 1 FROM vehicle WHERE id = ${id} AND garage_id = ${garage} AND archived_at IS NULL)
        OR (SELECT COUNT(*) FROM vehicle WHERE garage_id = ${garage} AND archived_at IS NULL) < ${Math.trunc(limit)})`,
    )
  }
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
): D1PreparedStatement[] {
  return [
    // The database would clear these by itself, and no other phone would hear of it.
    ...(MENTIONS[table] ?? []).map(({ table: other, field }) =>
      db
        .prepare(
          `UPDATE ${other} SET ${field} = NULL, rev = (SELECT rev FROM garage WHERE id = ?1)
           WHERE ${field} = ?2 AND garage_id = ?1`,
        )
        .bind(garageId, id),
    ),
    // Children go with their vehicle (ON DELETE CASCADE). Each is said to be gone
    // too: a phone that puts the vehicle back never hears that the vehicle went.
    ...(table === 'vehicle' ? CHILDREN : []).map((child) =>
      db
        .prepare(
          `INSERT INTO tombstone (garage_id, table_name, row_id, rev)
           SELECT garage_id, '${child}', id, (SELECT rev FROM garage WHERE id = ?1) FROM ${child}
           WHERE vehicle_id = ?2 AND garage_id = ?1
           ON CONFLICT (garage_id, table_name, row_id) DO UPDATE SET rev = excluded.rev`,
        )
        .bind(garageId, id),
    ),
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
 * made twice. A refused one is not remembered: it left nothing behind.
 */
export function remember(
  db: D1Database,
  op: string,
  garageId: string,
  now: number,
  written: { table: TableName; id: string } | null,
): D1PreparedStatement {
  const made = written
    ? `WHERE EXISTS (SELECT 1 FROM ${written.table} WHERE id = ?4 AND garage_id = ?1
         AND rev = (SELECT rev FROM garage WHERE id = ?1))`
    : 'WHERE 1 = 1'
  return db
    .prepare(
      `INSERT INTO applied (garage_id, op, at) SELECT ?1, ?2, ?3 ${made}
       ON CONFLICT (garage_id, op) DO NOTHING`,
    )
    .bind(garageId, op, now, ...(written ? [written.id] : []))
}
