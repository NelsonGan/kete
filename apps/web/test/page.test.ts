import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { en } from '../src/copy/en.ts'
import { ms } from '../src/copy/ms.ts'
import { page } from '../src/page/page.ts'
import { rides } from '../src/rides.ts'

const file = (path: string) => new URL(`../public/${path}`, import.meta.url)
const asked = new Set<string>()
const assets = {
  url: (path: string) => {
    asked.add(path)
    return `/_a/${path}`
  },
  css: '',
  script: '/_a/main.js',
}
const pages = { en: page('en', en, assets), ms: page('ms', ms, assets) }

test('every picture and font the pages ask for is there', () => {
  assert.ok(asked.size > 30)
  for (const path of asked) assert.ok(existsSync(file(path)), path)
})

test('each page names itself, the other one, and where to choose', () => {
  for (const [language, html] of Object.entries(pages)) {
    assert.match(html, new RegExp(`<html lang="${language}">`))
    assert.ok(html.includes(`rel="canonical" href="https://kete.my/${language}/"`))
    for (const [tag, path] of [
      ['en-MY', '/en/'],
      ['ms-MY', '/ms/'],
      ['x-default', '/'],
    ])
      assert.ok(html.includes(`hreflang="${tag}" href="https://kete.my${path}"`), tag)
    assert.equal(html.match(/<h1/g)?.length, 1)
  }
})

test('titles and descriptions fit in a search result', () => {
  for (const copy of [en, ms]) {
    assert.ok(copy.title.length <= 60, copy.title)
    assert.ok(copy.description.length <= 160, String(copy.description.length))
  }
})

test('structured data is sound and claims no price and no rating', () => {
  for (const html of Object.values(pages)) {
    const data = /ld\+json">(.*?)<\/script>/s.exec(html)?.[1] ?? ''
    assert.ok(JSON.parse(data)['@graph'].length)
    assert.doesNotMatch(data, /offers|rating[VC]|aggregateRating|review/i)
  }
})

test('no placeholder is left unfilled, and nothing links to a store', () => {
  for (const html of Object.values(pages)) {
    const shown = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '')
    assert.doesNotMatch(shown, /\{\w+\}|undefined|NaN/)
    assert.doesNotMatch(html, /apps\.apple\.com|play\.google\.com/)
    assert.doesNotMatch(html, /\u2014/)
    assert.match(shown, /JPJ/)
  }
})

test('nothing is loaded from anywhere else', () => {
  for (const html of Object.values(pages))
    for (const [, url] of html.matchAll(/(?:src|srcset)="([^"]+)"/g))
      assert.ok(url?.startsWith('/_a/'), url)
})

test('every vehicle on the page has its three pictures', () => {
  for (const { look } of rides)
    for (const size of ['1000', '560', 'thumb'])
      assert.ok(readFileSync(file(`cars/${look}-${size}.webp`)).length > 500, look)
})
