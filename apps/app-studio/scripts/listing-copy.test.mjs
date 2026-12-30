import assert from 'node:assert/strict';
import test from 'node:test';
import { KEYWORDS, NAMES, PLAY_SHORT_DESCRIPTIONS, PROMOTIONAL_TEXT, SUBTITLES } from '../src/data/listingCopy.mjs';
import { copyForStoreLocale } from '../src/data/storeUpload.mjs';

const LIMITS = [[NAMES, 30, 'name'], [SUBTITLES, 30, 'subtitle'], [KEYWORDS, 100, 'keywords'], [PROMOTIONAL_TEXT, 170, 'promotional text'], [PLAY_SHORT_DESCRIPTIONS, 80, 'short description']];
const HAN = /\p{Script=Han}/u;

test('every listing string is there in all three languages and fits its field', () => {
  for (const [copy, limit, field] of LIMITS) {
    assert.deepEqual(Object.keys(copy), ['en', 'ms', 'zh'], field);
    for (const [locale, text] of Object.entries(copy)) assert.ok(text.trim() && text.length <= limit, `${locale} ${field} is ${text.length}`);
  }
});

test('no keyword is wasted on a word Apple already has from the name or subtitle', () => {
  for (const [locale, keywords] of Object.entries(KEYWORDS)) {
    assert.ok(!/,\s|\s,/.test(keywords), `${locale} has a space beside a comma`);
    const words = keywords.split(',');
    assert.equal(new Set(words).size, words.length, `${locale} repeats a keyword`);
    const taken = `${NAMES[locale]} ${SUBTITLES[locale]}`.toLowerCase();
    const whole = new Set(taken.split(/[^\p{L}\p{N}]+/u));
    for (const word of words) assert.ok(!(HAN.test(word) ? taken.includes(word) : whole.has(word)), `${locale}: ${word}`);
  }
});

test('Kete never looks like a government app, and never states a price', () => {
  for (const [copy, , field] of LIMITS) for (const [locale, text] of Object.entries(copy)) {
    assert.ok(!/\bJPJ\b|MyJPJ|official|rasmi|官方/i.test(text), `${locale} ${field}`);
    assert.ok(!/RM\s?\d/i.test(text), `${locale} ${field} has a price`);
    if (field !== 'promotional text' && field !== 'short description') assert.ok(!/BUDI/i.test(text), `${locale} ${field}`);
  }
});

test('a store locale override replaces only the fields it names', () => {
  const copy = { keywords: 'shared', subtitle: 'Shared', storeLocales: { 'en-GB': { keywords: 'regional' } } };
  assert.deepEqual(copyForStoreLocale(copy, 'en-GB'), { keywords: 'regional', subtitle: 'Shared' });
  assert.deepEqual(copyForStoreLocale(copy, 'ms'), { keywords: 'shared', subtitle: 'Shared' });
});
