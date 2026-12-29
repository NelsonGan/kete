import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copies } from '../src/copy/index.ts'
import { readMessage, supportEmail } from '../src/message.ts'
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

const typed = {
  name: ' Aina \r\nBcc: x ',
  email: ' aina+kete@example.test ',
  message: ' RM50? <b>100%</b>\n油价 ',
}

test('a message becomes an email to us that answers the visitor', () => {
  const message = readMessage(typed)
  assert.ok(message)
  assert.deepEqual(supportEmail(message), {
    from: { email: 'support@kete.my', name: 'Kete contact form' },
    to: 'support@kete.my',
    replyTo: 'aina+kete@example.test',
    subject: 'Kete contact form: Aina Bcc: x',
    text: 'RM50? <b>100%</b>\n油价\n\nAina Bcc: x\naina+kete@example.test',
  })
})

test('anything missing, too long or without a real address is refused', () => {
  for (const wrong of [
    null,
    'text',
    {},
    { ...typed, name: '  ' },
    { ...typed, message: 5 },
    { ...typed, message: 'a'.repeat(3001) },
    { ...typed, email: 'aina' },
    { ...typed, email: 'a@b.test, c@d.test' },
    { ...typed, email: 'a@b.test\r\nBcc: c@d.test' },
  ])
    assert.equal(readMessage(wrong), null, JSON.stringify(wrong)?.slice(0, 80))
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
