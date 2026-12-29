import type { PoiKind } from '@kete/shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'test-renderer'
import { useNearby, usePlaceSearch } from '../queries'

jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({ getString: jest.fn(), set: jest.fn(), remove: jest.fn() }),
}))
jest.mock('@/lib/store', () => ({ wipe: jest.fn() }))
jest.mock('../session', () => ({}))
// Never answers, as with no signal.
jest.mock('../api', () => ({ api: () => new Promise(() => undefined) }))

const KL = { lat: 3.1579, lon: 101.7116 }
const NEXT_SQUARE = { lat: 3.2179, lon: 101.7116 }
let shown: string[] | undefined
let client: QueryClient
let root: ReturnType<typeof createRoot>
beforeEach(() => {
  shown = undefined
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })
  root = createRoot()
})
// Even after a failure: a mounted query holds a timer that keeps Jest from ending.
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
})

function Probe({ kind, at }: { kind: PoiKind; at: typeof KL }) {
  shown = useNearby(kind, at).data?.places.map((p) => p.id)
  return null
}
function Search({ text }: { text: string }) {
  shown = usePlaceSearch(text, null).data?.places.map((p) => p.id)
  return null
}

test('the last places stay while driving on, but never stand in for another kind', async () => {
  client.setQueryData(['places', 'fuel', '63:2034'], { places: [{ id: 'shell' }], reach: 1 })
  const show = (kind: PoiKind, at: typeof KL) =>
    act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Probe kind={kind} at={at} />
        </QueryClientProvider>,
      ),
    )
  await show('fuel', KL)
  expect(shown).toEqual(['shell'])
  await show('fuel', NEXT_SQUARE)
  expect(shown).toEqual(['shell'])
  await show('charge', KL)
  expect(shown).toBeUndefined()
})

test('the last search stays while typing on, but never answers a different one', async () => {
  client.setQueryData(['place-search', null, 'shell'], { places: [{ id: 'shell' }] })
  const type = (text: string) =>
    act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Search text={text} />
        </QueryClientProvider>,
      ),
    )
  await type('Shell')
  expect(shown).toEqual(['shell'])
  await type('Shell A')
  expect(shown).toEqual(['shell'])
  await type('')
  await type('Gentari')
  expect(shown).toBeUndefined()
})
