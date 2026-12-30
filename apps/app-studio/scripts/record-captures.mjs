#!/usr/bin/env node
/**
 * Writes `capture.json` beside each set after its captures are replaced: the device, the
 * app commit they show and every file's checksum. `pnpm check:screenshots` reads it.
 *
 *   node scripts/record-captures.mjs [folder ...]
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { LOCALES, SCREENS, SETS } from './captures.mjs';

const wanted = process.argv.slice(2);
const unknown = wanted.filter((folder) => !SETS.some((s) => s.folder === folder));
if (unknown.length) {
  console.error(`No such set: ${unknown.join(', ')}. Use ${SETS.map((s) => s.folder).join(', ')}.`);
  process.exit(1);
}
const appCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
for (const set of SETS.filter((s) => !wanted.length || wanted.includes(s.folder))) {
  const root = new URL(`../public/assets/${set.folder}/`, import.meta.url);
  const sha256 = {};
  for (const locale of LOCALES)
    for (const screen of SCREENS)
      sha256[`${locale}/${screen}`] = createHash('sha256').update(await readFile(new URL(`${locale}/${screen}.png`, root))).digest('hex');
  const record = { device: set.device, width: set.width, height: set.height, takenOn: new Date().toISOString().slice(0, 10), appCommit, sha256 };
  await writeFile(new URL('capture.json', root), `${JSON.stringify(record, null, 2)}\n`);
  console.log(`${set.folder}: ${Object.keys(sha256).length} captures recorded`);
}
