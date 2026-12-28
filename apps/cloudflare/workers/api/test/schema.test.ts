import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SPECS, TABLE_NAMES } from '@kete/shared'
import { getAuth } from '../src/auth.ts'
import { openDatabases, world } from './fixture.ts'

test('every synced field has a column, and every column is a field', (t) => {
  const { app } = openDatabases(t)
  for (const table of TABLE_NAMES) {
    const columns = app.prepare(`PRAGMA table_info(${table})`).all() as {
      name: string
      notnull: number
    }[]
    assert.deepEqual(
      columns.map((c) => c.name).sort(),
      [...Object.keys(SPECS[table]), 'rev', 'updated_at'].sort(),
      table,
    )
    // A field an older app may leave out must be allowed to be empty.
    for (const [field, spec] of Object.entries(SPECS[table])) {
      const column = columns.find((c) => c.name === field)
      if ('opt' in spec && spec.opt) assert.equal(column?.notnull, 0, `${table}.${field}`)
    }
  }
})

test('the migrations have every table and column Better Auth uses', async (t) => {
  const { env } = world(t)
  const context = await getAuth(env).$context
  assert.ok(context.explicitSchemaCheck, 'Better Auth no longer offers its schema check')
  await context.explicitSchemaCheck()
})

test('operation receipts need no expiry index', (t) => {
  const { app } = openDatabases(t)
  assert.equal(
    app.prepare("SELECT 1 FROM sqlite_master WHERE name='applied_at_idx'").get(),
    undefined,
  )
})
