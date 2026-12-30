import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import {
  IOS_LOCALE_MAP, ANDROID_LOCALE_MAP,
  IOS_METADATA_LOCALE_MAP, ANDROID_METADATA_LOCALE_MAP,
} from '../src/data/storeLocales.mjs';

const source = fs.readFileSync(new URL('../src/data/appDescriptions.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext },
}).outputText;
const { APP_DESCRIPTIONS, DESCRIPTION_LOCALE_CODES, IOS_EXTRA_LINES } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
);

test('every screenshot language also uploads listing text', () => {
  for (const [screenshots, metadata] of [
    [IOS_LOCALE_MAP, IOS_METADATA_LOCALE_MAP],
    [ANDROID_LOCALE_MAP, ANDROID_METADATA_LOCALE_MAP],
  ]) {
    for (const [locale, storeLocales] of Object.entries(screenshots)) {
      for (const storeLocale of storeLocales) {
        assert.ok(metadata[locale]?.includes(storeLocale), `${locale} omits ${storeLocale} listing text`);
      }
    }
  }
});

test('every language has a description and a release note that can be sent', () => {
  const locales = new Set([...Object.keys(IOS_METADATA_LOCALE_MAP), ...Object.keys(ANDROID_METADATA_LOCALE_MAP)]);
  assert.deepEqual(new Set(DESCRIPTION_LOCALE_CODES), locales);
  assert.deepEqual(new Set(Object.keys(APP_DESCRIPTIONS)), locales);
  for (const locale of locales) {
    const { description, whatsNew } = APP_DESCRIPTIONS[locale];
    // The App Store adds a licence line, so there is room left under its 4,000.
    assert.ok(description.length < 3800, `${locale} description is ${description.length}`);
    assert.ok(whatsNew?.trim() && whatsNew.length < 500, `${locale} release note`);
    assert.ok(IOS_EXTRA_LINES[locale].includes('stdeula'), `${locale} has no licence line`);
  }
});

test('the government figures keep their sources, and the disclaimer stays', () => {
  for (const { description } of Object.values(APP_DESCRIPTIONS)) {
    for (const link of ['kete.my/terms', 'kete.my/privacy', 'data.gov.my', 'budimadani.gov.my', 'jpj.gov.my', 'met.gov.my'])
      assert.ok(description.includes(link), link);
    assert.match(description.split('\n\n')[0], /not a government app|bukan aplikasi kerajaan|不是政府应用/);
  }
});
