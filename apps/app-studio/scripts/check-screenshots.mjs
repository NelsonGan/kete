#!/usr/bin/env node
/** Every capture is there, the right size, the file that was recorded, and shown once. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { LOCALES, SCREENS, SETS } from './captures.mjs';

const seen = new Map();
for (const set of SETS) {
  const root = new URL(`../public/assets/${set.folder}/`, import.meta.url);
  const record = JSON.parse(await readFile(new URL('capture.json', root), 'utf8'));
  assert.match(record.appCommit, /^[0-9a-f]{40}$/, `${set.folder} does not say which app it shows`);
  for (const locale of LOCALES) {
    for (const screen of SCREENS) {
      const name = `${set.folder}/${locale}/${screen}`;
      const bytes = await readFile(new URL(`${locale}/${screen}.png`, root));
      assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${name} is not a PNG`);
      assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [set.width, set.height], `${name} is the wrong size`);
      const hash = createHash('sha256').update(bytes).digest('hex');
      assert.equal(record.sha256[`${locale}/${screen}`], hash, `${name} is not the capture that was recorded`);
      assert(!seen.has(hash), `${name} is the same picture as ${seen.get(hash)}`);
      seen.set(hash, name);
    }
  }
}
console.log(`${seen.size} captures checked: ${SETS.length} devices, ${LOCALES.length} languages.`);
