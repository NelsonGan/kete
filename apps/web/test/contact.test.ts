import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copies } from '../src/copy/index.ts'
import { mailto } from '../src/mailto.ts'
import { contactPage } from '../src/page/contact.ts'
import { LANGUAGES } from '../src/site.ts'

const assets = {
  url: (path: string) => `/_a/${path}`,
  css: '',
  script: '/_a/main.js',
  title: ['/_a/title.webp', '/_a/title-night.webp'] as [string, string],
  icon: '/_a/icon.webp',
  list: '/_a/vehicles.json',
}

test('the email keeps every character and line that was typed', () => {
  const link = new URL(
    mailto('support@kete.my', 'Kete', {
      name: ' Aina & Co ',
      email: 'aina+kete@example.test',
      message: 'RM50? 100% #1\n油价 = ok\r\nend',
    }),
  )
  assert.equal(link.pathname, 'support@kete.my')
  assert.equal(link.searchParams.get('subject'), 'Kete')
  assert.equal(
    link.searchParams.get('body'),
    'Name: Aina & Co\r\nEmail: aina+kete@example.test\r\n\r\nRM50? 100% #1\r\n油价 = ok\r\nend',
  )
})

test('each contact page has the form, the address, Discord and its two sisters', () => {
  for (const language of LANGUAGES) {
    const html = contactPage(language, copies[language], assets, '/_a/contact.js')
    assert.ok(html.includes(`rel="canonical" href="https://kete.my/${language}/contact/"`))
    for (const l of LANGUAGES) assert.ok(html.includes(`href="/${l}/contact/"`), l)
    for (const name of ['name', 'email', 'message']) assert.ok(html.includes(`name="${name}"`))
    assert.ok(html.includes('href="mailto:support@kete.my"'))
    assert.ok(html.includes('href="https://discord.gg/rFYCpcJhxd"'))
    assert.equal(html.match(/<h1/g)?.length, 1)
    assert.doesNotMatch(html, /undefined|NaN|\u2014/)
  }
})
