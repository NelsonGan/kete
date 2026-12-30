import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { copies } from '../src/copy/index.ts'
import { hold } from '../src/page/hold.ts'
import { page } from '../src/page/page.ts'
import { rides } from '../src/rides.ts'
import { LANGUAGES, NAMES } from '../src/site.ts'

const file = (path: string) => new URL(`../public/${path}`, import.meta.url)
const asked = new Set<string>()
const assets = {
  url: (path: string) => {
    asked.add(path)
    return `/_a/${path}`
  },
  css: '',
  script: '/_a/main.js',
  title: ['/_a/title.webp', '/_a/title-night.webp'] as [string, string],
  icon: '/_a/icon.webp',
  list: '/_a/vehicles.json',
}
const pages = LANGUAGES.map((language) => ({
  language,
  copy: copies[language],
  html: page(language, copies[language], assets),
}))

test('every picture and font the pages ask for is there', () => {
  assert.ok(asked.size > 30)
  for (const path of asked) assert.ok(existsSync(file(path)), path)
})

test('each page names itself, the others, and where to choose', () => {
  for (const { language, html } of pages) {
    assert.match(html, new RegExp(`<html lang="${NAMES[language].tag}">`))
    assert.ok(html.includes(`rel="canonical" href="https://kete.my/${language}/"`))
    for (const [tag, path] of [
      ['en-MY', '/en/'],
      ['ms-MY', '/ms/'],
      ['zh-Hans-MY', '/zh/'],
      ['x-default', '/'],
    ])
      assert.ok(html.includes(`hreflang="${tag}" href="https://kete.my${path}"`), tag)
    assert.equal(html.match(/<h1/g)?.length, 1)
  }
})

test('titles and descriptions fit in a search result', () => {
  // A Chinese character takes the room of two letters.
  const room = (text: string) => text.replace(/[\u3000-\uffef]/g, '  ').length
  for (const { copy } of pages) {
    assert.ok(room(copy.title) <= 60, copy.title)
    assert.ok(room(copy.description) <= 160, `${copy.description} ${room(copy.description)}`)
  }
})

test('structured data is sound and claims no price and no rating', () => {
  for (const { html } of pages) {
    const data = /ld\+json">(.*?)<\/script>/s.exec(html)?.[1] ?? ''
    assert.ok(JSON.parse(data)['@graph'].length)
    assert.doesNotMatch(data, /offers|rating[VC]|aggregateRating|review/i)
  }
})

test('no placeholder is left unfilled, and nothing links to a store', () => {
  for (const { html } of pages) {
    const shown = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '')
    assert.doesNotMatch(shown, /\{\w+\}|undefined|NaN/)
    assert.doesNotMatch(html, /apps\.apple\.com|play\.google\.com/)
    assert.doesNotMatch(html, /\u2014/)
    assert.match(shown, /JPJ/)
  }
})

test('both stores are shown twice, each with its badge', () => {
  for (const { copy, html } of pages)
    for (const store of ['App Store', 'Google Play'])
      assert.equal(
        html.split(`${store}</b></div> <span>${copy.storeBadge}</span>`).length,
        3,
        store,
      )
})

test('bugs and ideas go to Discord, from the section and the foot', () => {
  for (const { html } of pages)
    assert.equal(html.split('href="https://discord.gg/rFYCpcJhxd"').length, 3)
})

test('every page names the company with its number, the studio and the other apps', () => {
  for (const { html } of pages)
    for (const text of [
      'HelloTinkers PLT 202604003425 (LLP0048678-LGN)',
      'href="https://hellotinkers.com"',
      'href="https://ricecal.app"',
      'href="https://money2time.com"',
    ])
      assert.ok(html.includes(text), text)
})

test('nothing is loaded from anywhere else', () => {
  for (const { html } of pages)
    for (const [, url] of html.matchAll(/(?:src|srcset)="([^"]+)"/g))
      assert.match(url ?? '', /^\/(?!\/)/)
})

test('every vehicle on the page has its three pictures', () => {
  for (const { look } of rides)
    for (const size of ['1000', '640', 'thumb'])
      assert.ok(readFileSync(file(`cars/${look}-${size}.webp`)).length > 500, look)
})

test('the first paint is held before the body, for the script the page runs', () => {
  for (const { html } of pages) {
    const at = html.indexOf(`<script>${hold(assets.script)}</script>`)
    assert.ok(at > 0 && at < html.indexOf('<body>'))
    // Written whole, it would end the script it is in.
    assert.equal(hold(assets.script).includes('</script>'), false)
  }
})
