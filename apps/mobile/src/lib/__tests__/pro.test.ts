import { proScreen, proScreenTrying, readFrom, readTried } from '../pro'

test('the Pro screen knows what led to it, and takes no other word from a link', () => {
  expect(readFrom(new URLSearchParams(proScreen('scan').split('?')[1]).get('from'))).toBe('scan')
  expect(readFrom('VJY4827')).toBe('other')
  expect(readFrom(undefined)).toBe('other')
})

test('what is being tried goes along to the Pro screen', () => {
  const coat = { paint: '#C8202A', custom: { wheel: 'mesh', rim: '#C8A24A' } }
  const { params } = proScreenTrying({ id: 'one', ...coat })
  expect(readFrom(params.from)).toBe('studio')
  expect(readTried(params)).toEqual({ id: 'one', coat })
  // A link from outside can say anything.
  for (const bad of [
    {},
    { ...params, paint: 'red' },
    { ...params, custom: '{' },
    { ...params, custom: '[]' },
    { ...params, custom: '{}' },
    { ...params, custom: '{"wheel":5}' },
    { ...params, custom: ['{}'] },
  ])
    expect(readTried(bad)).toBeNull()
})
