import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { ANDROID_IMAGE_TYPES, ANDROID_LOCALE_MAP, ANDROID_MAX_SCREENSHOTS, IOS_DEVICE_TYPE, IOS_LOCALE_MAP, IOS_MAX_SCREENSHOTS } from '../src/data/storeLocales.mjs';
import { SCREENS, SETS } from './captures.mjs';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('each gallery goes to its own store, and an iPhone is never sent to Play', async () => {
  assert.deepEqual(Object.keys(IOS_DEVICE_TYPE), ['phone', 'duo', 'ipad']);
  assert.deepEqual(Object.keys(ANDROID_IMAGE_TYPES), ['android', 'tablet', 'feature', 'icon']);
  const modal = await read('../src/components/UploadModal.tsx');
  assert.match(modal, /device === 'phone' \|\| device === 'duo'\) return \['ios'\]/);
});

test('the story shows every capture once, panel second, and fits each store', async () => {
  const scenes = await read('../src/scenes/sceneData.tsx');
  assert.deepEqual([...scenes.matchAll(/\$\{p\}\/([^`]+)\.png/g)].map((m) => m[1]).sort(), SCREENS);
  const ids = [...scenes.matchAll(/\{ id: '([a-z]+)'/g)].map((m) => m[1]);
  assert.deepEqual(ids.slice(0, 3), ['home', 'panel', 'care']);
  // The last is the one Play has no room for.
  assert.equal(ids.at(-1), 'month');
  assert.match(scenes, /gallery === 'android'\s*\? \[\]/);
  assert.ok(ids.length - 1 <= ANDROID_MAX_SCREENSHOTS);
  assert.ok(ids.length <= IOS_MAX_SCREENSHOTS);
});

test('every set the scenes name is one that is checked', async () => {
  const scenes = await read('../src/scenes/sceneData.tsx');
  assert.deepEqual([...scenes.matchAll(/'(screenshots-[a-z-]+)'/g)].map((m) => m[1]).sort(), SETS.map((s) => s.folder).sort());
});

test('no two languages write the same store listing', () => {
  for (const map of [IOS_LOCALE_MAP, ANDROID_LOCALE_MAP]) {
    const all = Object.values(map).flat();
    assert.equal(new Set(all).size, all.length);
  }
});

test('the palette is the app’s', async () => {
  const app = await read('../../mobile/src/theme/tokens.ts');
  const own = await read('../src/components/tokens.ts');
  for (const name of ['canvas', 'ink', 'yellow', 'fuel', 'toll', 'wash', 'care', 'cover'])
    assert.equal(own.match(new RegExp(`\\b${name}: '(#\\w+)'`))?.[1], app.match(new RegExp(`\\b${name}: '(#\\w+)'`))?.[1], name);
});
