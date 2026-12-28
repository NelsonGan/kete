import { readdirSync, readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

export function database(file = ':memory:') {
  const sql = new DatabaseSync(file)
  const d1 = new URL('../../../d1/', import.meta.url)
  const migrations = readdirSync(new URL('app/migrations/', d1)).sort()
  for (const schema of [...migrations.map((m) => `app/migrations/${m}`), 'common/schema.sql']) {
    sql.exec(readFileSync(new URL(schema, d1), 'utf8'))
  }
  const erased: string[] = []
  function prepare(query: string) {
    const statement = sql.prepare(query)
    function bind(...values: (string | number | null)[]) {
      return {
        bind,
        all: () => ({ results: statement.all(...values) }),
        first: (key: string) => statement.get(...values)?.[key] ?? null,
        run: () => ({ meta: statement.run(...values) }),
      }
    }
    return bind()
  }
  const db = {
    prepare,
    batch: (statements: ReturnType<typeof prepare>[]) => statements.map((s) => s.run()),
  } as unknown as D1Database
  const MEDIA = {
    delete: async (keys: string[]) => void erased.push(...keys),
  } as unknown as R2Bucket
  return { sql, DB: db, COMMON: db, MEDIA, erased }
}
