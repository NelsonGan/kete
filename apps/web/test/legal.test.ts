import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copies } from '../src/copy/index.ts'
import { DOCUMENTS, documents } from '../src/legal/index.ts'
import { legalPage } from '../src/page/legal.ts'
import { COMPANY, LANGUAGES } from '../src/site.ts'

const assets = {
  url: (path: string) => `/_a/${path}`,
  css: '',
  script: '/_a/main.js',
  title: ['/_a/title.webp', '/_a/title-night.webp'] as [string, string],
  icon: '/_a/icon.webp',
  list: '/_a/vehicles.json',
}

test('each document names the company, answers by email and has its two sisters', () => {
  for (const language of LANGUAGES)
    for (const name of DOCUMENTS) {
      const html = legalPage(language, copies[language], assets, name, '/_a/visit.js')
      const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'))
      assert.ok(html.includes(`rel="canonical" href="https://kete.my/${language}/${name}/"`))
      for (const l of LANGUAGES) assert.ok(html.includes(`href="/${l}/${name}/"`), l)
      assert.ok(main.includes(COMPANY), `${language} ${name}`)
      assert.match(main, /mailto:support@kete\.my/)
      assert.equal(html.match(/<h1/g)?.length, 1)
      assert.doesNotMatch(html, /undefined|\{company\}|\{mail\}|\u2014/)
      // A link inside a document stays in its language.
      for (const [, to] of main.matchAll(/href="\/([^/]+)\//g)) assert.equal(to, language)
    }
})

test('the three languages say the same things in the same order', () => {
  for (const name of DOCUMENTS)
    for (const language of LANGUAGES) {
      const shape = (l: typeof language) =>
        documents[l][name].sections.map(([, html]) => html.match(/<(?:p|li|b|a)\b/g)?.length)
      assert.deepEqual(shape(language), shape('en'), `${language} ${name}`)
    }
})

test('what the stores look for is there', () => {
  for (const language of LANGUAGES) {
    const text = (name: (typeof DOCUMENTS)[number]) =>
      documents[language][name].sections.map(([, html]) => html).join('')
    // Everybody who handles data, the AI that reads photos among them.
    for (const who of [
      'Cloudflare',
      'OpenRouter',
      'Anthropic',
      'RevenueCat',
      'PostHog',
      'Google Analytics',
    ])
      assert.ok(text('privacy').includes(who), who)
    assert.match(text('privacy'), /delete-account/)
    assert.match(text('terms'), /24[\s\S]*apple\.com\/legal/)
    assert.match(text('terms'), /JPJ/)
    assert.match(text('delete-account'), /mailto:support@kete\.my\?subject=/)
    // The question on the front page leads to the page in its own language.
    assert.ok(JSON.stringify(copies[language]).includes(`"/${language}/delete-account/"`))
  }
})
