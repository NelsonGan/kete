import assert from 'node:assert/strict'
import { test } from 'node:test'
import { campaignOf, deviceOf, mayMeasure, sourceOf, timeId, visitOf } from '../src/measure.ts'

test('only kete.my counts visits, and not for a program or a browser that asks it not to', () => {
  assert.equal(mayMeasure('kete.my', { userAgent: 'Mozilla/5.0 Chrome/152.0' }), true)
  assert.equal(mayMeasure('kete.my', { doNotTrack: '0', globalPrivacyControl: false }), true)
  assert.equal(mayMeasure('localhost', {}), false)
  assert.equal(mayMeasure('kete.my', { doNotTrack: '1' }), false)
  assert.equal(mayMeasure('kete.my', { globalPrivacyControl: true }), false)
  assert.equal(mayMeasure('kete.my', { webdriver: true }), false)
  assert.equal(mayMeasure('kete.my', { quiet: true }), false)
  assert.equal(mayMeasure('kete.my', { userAgent: 'Googlebot/2.1' }), false)
})

test('another site is named without its page, and ours without what follows', () => {
  assert.equal(sourceOf('https://google.com/search?q=private'), 'https://google.com')
  assert.equal(sourceOf('https://kete.my/ms/?a=1#b'), 'https://kete.my/ms/')
  assert.equal(sourceOf('https://kete.my/invite/aina@example.com'), 'https://kete.my')
  assert.equal(sourceOf(''), undefined)
})

test('a campaign is kept only when it is a plain tag', () => {
  assert.deepEqual(campaignOf('?utm_source=tiktok&utm_campaign=launch-2027&fbclid=abc'), {
    source: 'tiktok',
    campaign: 'launch-2027',
  })
  assert.deepEqual(
    campaignOf(
      '?utm_source=aina%40example.com&utm_medium=0123456789&utm_content=a+long+note&utm_term=x',
    ),
    {},
  )
})

test('the browser, system and size are told apart', () => {
  const chrome = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0'
  assert.deepEqual(deviceOf(`Mozilla/5.0 (Linux; Android 16; K) ${chrome} Mobile Safari/537.36`), {
    $browser: 'Chrome',
    $os: 'Android',
    $device_type: 'Mobile',
  })
  assert.deepEqual(deviceOf(`Mozilla/5.0 (Windows NT 10.0) ${chrome} Safari/537.36 Edg/152.0`), {
    $browser: 'Microsoft Edge',
    $os: 'Windows',
    $device_type: 'Desktop',
  })
  assert.deepEqual(
    deviceOf(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) Version/27.0 Mobile/15E148 Safari/604.1',
    ),
    { $browser: 'Safari', $os: 'iOS', $device_type: 'Mobile' },
  )
})

test('a visit goes on until half an hour of quiet, and the visitor after it', () => {
  const now = Date.UTC(2026, 11, 31)
  const id = timeId(now)
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  assert.equal(Number.parseInt(id.replace('-', '').slice(0, 12), 16), now)
  const one = visitOf(null, now)
  const same = visitOf(JSON.stringify(one), now + 60_000)
  assert.equal(same.session, one.session)
  const later = visitOf(JSON.stringify(same), now + 60 * 60_000)
  assert.equal(later.visitor, one.visitor)
  assert.notEqual(later.session, one.session)
  for (const odd of ['{', '7', '{"visitor":"aina@example.com","session":"x","at":1}'])
    assert.notEqual(visitOf(odd, now).visitor, 'aina@example.com')
})
