import { forgetWho, identify, setSink, track } from '../analytics'

test('nothing is sent until there is somewhere to send it, and then only what was said', () => {
  const sent: unknown[] = []
  track('Pro Viewed', { pro: false, from: 'other' })
  setSink({
    track: (event, properties) => sent.push([event, properties]),
    identify: (id) => sent.push(id),
    forget: () => sent.push('forgot'),
  })
  identify('u1')
  track('Shared', { what: 'pdf' })
  forgetWho()
  expect(sent).toEqual(['u1', ['Shared', { what: 'pdf' }], 'forgot'])
  setSink(null)
})
