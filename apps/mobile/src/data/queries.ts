import { reference as bundled } from '@kete/data'
import {
  cellOf,
  dateOf,
  type Poi,
  type PoiKind,
  type PriceWeek,
  priceHistory,
  pricesOn,
  type Reference,
  type ScanResult,
} from '@kete/shared'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { createMMKV } from 'react-native-mmkv'
import { wipe } from '@/lib/store'
import { ApiError, api, request } from './api'
import bundledPrices from './prices.json'
import { useSession } from './session'

/**
 * What is read from the server and not part of the garage: rates and prices, what
 * is nearby, the weather, the account. Cached on the phone, so the last answer is
 * there before the next one.
 */
const storage = createMMKV({ id: 'kete-queries' })
export const persister = createSyncStoragePersister({
  storage: {
    getItem: (key) => storage.getString(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => void storage.remove(key),
  },
  key: 'queries',
})
/** Everything the server ever answered, gone from the file and not only from the list. */
export const forgetAnswers = () => wipe(storage)
const DAY = 86_400_000

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // The default throws an answer away after five minutes, before it could be
      // read back on the next launch.
      gcTime: 30 * DAY,
      staleTime: 60_000,
      retry: (count, error) =>
        count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
    mutations: { retry: 0 },
  },
})

const keys = {
  reference: ['reference'] as const,
  methods: ['methods'] as const,
  places: (kind: PoiKind, cell: string) => ['places', kind, cell] as const,
  search: (kind: PoiKind | null, query: string) => ['place-search', kind, query] as const,
  weather: (cell: string) => ['weather', cell] as const,
  account: (user: string) => ['account', user] as const,
}

interface ReferenceAnswer {
  reference: Reference
  prices: PriceWeek[]
}
const FALLBACK: ReferenceAnswer = { reference: bundled, prices: bundledPrices as PriceWeek[] }

/** Rates and prices: the server's when there are newer ones, the app's own until then. */
export function useReference(): ReferenceAnswer {
  const { data } = useQuery({
    queryKey: keys.reference,
    queryFn: () => api<ReferenceAnswer>('/v1/reference'),
    staleTime: 30 * 60_000,
  })
  return useMemo(() => {
    if (!data) return FALLBACK
    return {
      reference:
        data.reference.version >= bundled.version && data.reference.roadTax.islands
          ? data.reference
          : bundled,
      prices: priceHistory(FALLBACK.prices, data.prices),
    }
  }, [data])
}

/** This week's pump prices, or a given day's. */
export function usePriceWeek(at = Date.now()): PriceWeek {
  const { prices } = useReference()
  const date = dateOf(at)
  return useMemo(() => pricesOn(prices, date) ?? (FALLBACK.prices[0] as PriceWeek), [prices, date])
}

interface SignInMethods {
  apple: boolean
  google: boolean
  email: boolean
}
export const useSignInMethods = () =>
  useQuery({ queryKey: keys.methods, queryFn: () => api<SignInMethods>('/v1/methods') })

export function useNearby(kind: PoiKind, at: { lat: number; lon: number } | null) {
  const cell = at ? cellOf(at.lat, at.lon) : null
  return useQuery({
    queryKey: keys.places(kind, cell ?? ''),
    queryFn: () => api<{ places: Poi[]; reach: number }>(`/v1/places/${kind}/${cell}`),
    enabled: cell !== null,
    staleTime: DAY,
    // Crossing into the next square keeps the last one's places on the map. Another
    // kind does not: petrol stations are no answer for somebody asking for a charger.
    placeholderData: (before, query) => (query?.queryKey[1] === kind ? before : undefined),
  })
}

export function usePlaceSearch(query: string, kind: PoiKind | null) {
  const text = query.trim()
  return useQuery({
    queryKey: keys.search(kind, text.toLowerCase()),
    queryFn: ({ signal }) =>
      api<{ places: Poi[] }>(
        `/v1/places?q=${encodeURIComponent(text)}${kind ? `&kind=${kind}` : ''}`,
        { signal },
      ),
    enabled: text.length >= 2,
    // Typing on, or deleting a letter, keeps the list steady. A different search
    // starts empty, or with no signal it would show the last one's answer.
    placeholderData: (before, query) => {
      const last = String(query?.queryKey.at(-1) ?? '')
      const now = text.toLowerCase()
      return last && (now.startsWith(last) || last.startsWith(now)) ? before : undefined
    },
    staleTime: DAY,
  })
}

export interface WeatherDay {
  date: string
  rain: 'none' | 'some' | 'storm'
  when: ('morning' | 'afternoon' | 'night')[]
  min: number
  max: number
}
export function useWeather(at: { lat: number; lon: number } | null) {
  const cell = at ? cellOf(at.lat, at.lon) : null
  return useQuery({
    queryKey: keys.weather(cell ?? ''),
    queryFn: () => api<{ area: string | null; days: WeatherDay[] }>(`/v1/weather/${cell}`),
    enabled: cell !== null,
    staleTime: 3 * 3_600_000,
  })
}

interface Account {
  user: { id: string; email: string; name: string }
  pro: boolean
  personalPro?: boolean
  scans: { used: number; limit: number }
  settings: { language: string | null; prefs: Record<string, unknown> }
  subscription: {
    store: string | null
    trial: boolean
    renews: boolean
    expires_at: number | null
  } | null
}
export function useAccount() {
  const { user } = useSession()
  return useQuery({
    queryKey: keys.account(user?.id ?? ''),
    queryFn: () => api<Account>('/v1/account'),
    enabled: Boolean(user),
    // A trial is cancelled in the store, and the reminder of its payment goes with it.
    staleTime: (query) => (query.state.data?.subscription?.trial ? 30_000 : 5 * 60_000),
  })
}
export const usePro = (): boolean => useAccount().data?.pro ?? false

/** Reads a photo. Offline is said at once instead of being queued: the answer is wanted now. */
export function useScan() {
  const client = useQueryClient()
  const { user } = useSession()
  return useMutation({
    networkMode: 'always',
    mutationFn: async (bytes: Uint8Array) => {
      const response = await request('/v1/scan', {
        method: 'POST',
        body: bytes as unknown as BodyInit,
        headers: { 'content-type': 'image/jpeg' },
        timeoutMs: 50_000,
      })
      return (await response.json()) as { result: ScanResult; scans: Account['scans'] }
    },
    onSuccess: ({ scans }) => {
      client.setQueryData<Account>(keys.account(user?.id ?? ''), (old) =>
        old ? { ...old, scans } : old,
      )
    },
  })
}
