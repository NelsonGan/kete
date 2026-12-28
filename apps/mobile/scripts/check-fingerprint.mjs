#!/usr/bin/env node
/**
 * `pnpm check` step: fails when `fingerprint.json` no longer matches the
 * native interface this checkout builds (README: Over-the-air updates).
 *
 * Store builds embed the committed fingerprint. Rewrite a missing or
 * stale one so a native change cannot silently reach older binaries.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = join(dirname(fileURLToPath(import.meta.url)), '..')
const file = join(app, 'fingerprint.json')
const hashes = () => {
  const { ios, android } = JSON.parse(readFileSync(file, 'utf8'))
  return `${ios.hash} ${android.hash}`
}

const before = existsSync(file) ? hashes() : null
execFileSync('npx', ['--no-install', 'hot-updater', 'fingerprint', 'create'], {
  cwd: app,
  stdio: ['ignore', 'ignore', 'inherit'],
})
if (hashes() !== before) {
  console.error(
    'apps/mobile/fingerprint.json was stale: a native input changed. It has been rewritten; commit it.\n' +
      'A new fingerprint means this change ships as a store build, not an update (README: Over-the-air updates).',
  )
  process.exit(1)
}
console.log('fingerprint.json is current.')
