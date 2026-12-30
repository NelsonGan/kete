import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { briefError, commitCannotSubmit, mergeReleaseNotes, opaqueCopy, refusedToHold } from '../src/data/storeUpload.mjs';
import { shouldCommitAndroidEdit, requireSuccessfulUpload } from '../src/utils/uploadPolicy.mjs';

test('only a complete successful upload commits the store edit', () => {
  assert.equal(shouldCommitAndroidEdit(false, 0, 26), true);
  assert.equal(shouldCommitAndroidEdit(false, 1, 25), false);
  assert.equal(shouldCommitAndroidEdit(false, 26, 0), false);
  assert.equal(shouldCommitAndroidEdit(true, 0, 26), false);
  assert.equal(shouldCommitAndroidEdit(false, 0, 0), false);
});

test('per-listing errors in HTTP 200 responses count as failed uploads', () => {
  assert.throws(() => requireSuccessfulUpload({ uploaded: ['en-US'], errors: ['en-GB failed'] }), /en-GB failed/);
  assert.throws(() => requireSuccessfulUpload({ uploaded: [], errors: [] }), /No images/);
  assert.deepEqual(requireSuccessfulUpload({ uploaded: ['zh-TW', 'zh-HK'] }), { uploaded: ['zh-TW', 'zh-HK'] });
  assert.deepEqual(requireSuccessfulUpload({ skipped: true }), { skipped: true });
});

test('a store gets a copy with no alpha channel and the same picture', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kete-alpha-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  await sharp({ create: { width: 4, height: 4, channels: 4, background: { r: 255, g: 203, b: 5, alpha: 1 } } }).png().toFile(path.join(dir, '01-dash.png'));
  assert.equal((await sharp(path.join(dir, '01-dash.png')).metadata()).hasAlpha, true);
  const copy = await opaqueCopy(dir);
  t.after(() => fs.rmSync(copy, { recursive: true, force: true }));
  const sent = sharp(path.join(copy, '01-dash.png'));
  assert.equal((await sent.metadata()).hasAlpha, false);
  assert.deepEqual([...(await sent.raw().toBuffer()).subarray(0, 3)], [255, 203, 5]);
});

test('a store error is the reason, not the note printed before it', () => {
  assert.equal(briefError({ stderr: 'Note: stored elsewhere\nError: 1 problem:\n  alpha channel', code: 1 }), 'Error: 1 problem: alpha channel');
});

test('a Play commit that could go to review is never made plainly', () => {
  const production = (status) => [{ track: 'production', releases: [{ status }] }];
  assert.equal(commitCannotSubmit(undefined), false);
  assert.equal(commitCannotSubmit(production('completed')), false);
  assert.equal(commitCannotSubmit(production('inProgress')), false);
  assert.equal(commitCannotSubmit(production('draft')), true);
  assert.equal(commitCannotSubmit([{ track: 'internal', releases: [{ status: 'completed' }] }]), true);
});

test('sending one release note keeps the others', () => {
  const kept = { language: 'ms', text: 'lama' };
  assert.deepEqual(mergeReleaseNotes([kept, { language: 'en-US', text: 'old' }], [{ language: 'en-US', text: 'new' }]), [kept, { language: 'en-US', text: 'new' }]);
});

test('only Play saying so counts as refusing to hold changes back', () => {
  assert.equal(refusedToHold('Error 400: The query parameter changesNotSentForReview must not be set.'), true);
  assert.equal(refusedToHold('Post "https://host/edits/1:commit?changesNotSentForReview=true": context deadline exceeded'), false);
});

test('both upload commands start, and stop when the store CLI is missing', () => {
  for (const script of ['upload-ios.mjs', 'upload-android.mjs']) {
    const res = spawnSync(process.execPath, [new URL(script, import.meta.url).pathname, '--dry-run'], { env: { PATH: '' }, encoding: 'utf8', cwd: os.tmpdir() });
    assert.equal(res.status, 1, script);
    assert.match(res.stderr, /^Not ready: /, script);
  }
});
