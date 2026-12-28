import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

export function database(file = ':memory:') {
  const sql = new DatabaseSync(file)
  for (const schema of ['app/migrations/0001_init.sql', 'common/schema.sql']) {
    sql.exec(readFileSync(new URL(`../../../d1/${schema}`, import.meta.url), 'utf8'))
  }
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
  return { sql, DB: db, COMMON: db }
}
