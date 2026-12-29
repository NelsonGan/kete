import { createJsonStore } from '@/lib/store'

/** What a driver can say they want to keep an eye on, commonest first. */
export const TRACKS = ['fuel', 'care', 'cover', 'prices', 'wash', 'work'] as const
export type Track = (typeof TRACKS)[number]
const DEFAULTS: readonly Track[] = ['fuel', 'care', 'cover', 'prices']

const store = createJsonStore<readonly Track[]>('kete-tracks', (stored) =>
  Array.isArray(stored) ? TRACKS.filter((track) => stored.includes(track)) : DEFAULTS,
)
const KEY = 'tracks'

/** Decides which cards the dash has, and what setup asks about. */
export const useTracks = () => store.useValue(KEY)
export const getTracks = () => store.get(KEY)
export const toggleTrack = (track: Track) => {
  const now = store.get(KEY)
  store.set(
    KEY,
    TRACKS.filter((x) => (x === track ? !now.includes(x) : now.includes(x))),
  )
}
