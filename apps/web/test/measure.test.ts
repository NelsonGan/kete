import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleaned, mayMeasure, sourceOf } from '../src/measure.ts'

test('only kete.my counts visits, and not for a browser that asks it not to', () => {
  assert.equal(mayMeasure('kete.my', {}), true)
  assert.equal(mayMeasure('kete.my', { doNotTrack: '0', globalPrivacyControl: false }), true)
  assert.equal(mayMeasure('localhost', {}), false)
  assert.equal(mayMeasure('kete.my', { doNotTrack: '1' }), false)
  assert.equal(mayMeasure('kete.my', { globalPrivacyControl: true }), false)
})

test('another site is named without its page, and ours without what follows', () => {
  assert.equal(sourceOf('https://forum.example/t/9?user=aina'), 'https://forum.example')
  assert.equal(sourceOf('https://kete.my/ms/?a=1#b'), 'https://kete.my/ms/')
  assert.equal(sourceOf(''), undefined)
})

test('an event keeps the campaign and loses what a link says about one person', () => {
  const sent = cleaned({
    event: '$pageview',
    properties: {
      $current_url: 'https://kete.my/en/?fbclid=abc&utm_source=tiktok#x',
      $session_entry_url: 'https://kete.my/en/?gclid=1',
      $referrer: 'https://forum.example/t/9?user=aina',
      $session_entry_fbclid: 'abc',
      fbclid: 'abc',
      utm_source: 'tiktok',
      $set_once: {
        $initial_current_url: 'https://kete.my/en/?email=a@b.c',
        $initial_referrer: '$direct',
        $initial_gclid: '1',
      },
    },
  })
  assert.deepEqual(sent?.properties, {
    $current_url: 'https://kete.my/en/',
    $session_entry_url: 'https://kete.my/en/',
    $referrer: 'https://forum.example',
    utm_source: 'tiktok',
    $set_once: { $initial_current_url: 'https://kete.my/en/', $initial_referrer: '$direct' },
  })
  assert.equal(cleaned(null), null)
})
