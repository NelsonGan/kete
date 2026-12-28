import * as Location from 'expo-location'
import { useCallback, useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { createJsonStore } from './store'

export interface Position {
  lat: number
  lon: number
  /** Degrees from north, when the phone is moving fast enough to know. */
  heading: number | null
  at: number
}

const store = createJsonStore<Position | null>('kete-position', (v) =>
  v && typeof v === 'object' && 'lat' in v ? (v as Position) : null,
)
const KEY = 'last'

export type LocationState = 'unknown' | 'ask' | 'allowed' | 'refused'

async function permission(): Promise<LocationState> {
  const { granted, canAskAgain, status } = await Location.getForegroundPermissionsAsync()
  if (granted) return 'allowed'
  return status === 'undetermined' || canAskAgain ? 'ask' : 'refused'
}

const toPosition = (fix: Location.LocationObject): Position => ({
  lat: fix.coords.latitude,
  lon: fix.coords.longitude,
  // Standing still, a phone makes a heading up.
  heading:
    fix.coords.heading !== null && fix.coords.heading >= 0 && (fix.coords.speed ?? 0) > 2
      ? fix.coords.heading
      : null,
  at: fix.timestamp,
})

/**
 * Where the phone is, only ever while the app is open and only if allowed.
 *
 * It never asks by itself: `ask` is for a button, after the screen has said what
 * the driver gets for it.
 */
export function useLocation({ watch = false }: { watch?: boolean } = {}) {
  const last = store.useValue(KEY)
  const [state, setState] = useState<LocationState>('unknown')

  const check = useCallback(() => {
    void permission()
      .then(setState)
      .catch(() => setState('refused'))
  }, [])
  useEffect(() => {
    check()
    // Somebody may come back from Settings having changed it.
    const front = AppState.addEventListener('change', (s) => s === 'active' && check())
    return () => front.remove()
  }, [check])

  useEffect(() => {
    if (state !== 'allowed') return
    let stop: (() => void) | null = null
    let live = true
    void (async () => {
      const recent = await Location.getLastKnownPositionAsync({ maxAge: 120_000 }).catch(() => null)
      if (recent && live) store.set(KEY, toPosition(recent))
      if (watch) {
        const sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 25, timeInterval: 4_000 },
          (fix) => store.set(KEY, toPosition(fix)),
        ).catch(() => null)
        if (sub && live) stop = () => sub.remove()
        else sub?.remove()
      } else {
        const fix = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }).catch(() => null)
        if (fix && live) store.set(KEY, toPosition(fix))
      }
    })()
    return () => {
      live = false
      stop?.()
    }
  }, [state, watch])

  const ask = useCallback(async (): Promise<boolean> => {
    const answer = await Location.requestForegroundPermissionsAsync().catch(() => null)
    const allowed = answer?.granted ?? false
    setState(allowed ? 'allowed' : answer?.canAskAgain ? 'ask' : 'refused')
    return allowed
  }, [])

  return {
    state,
    ask,
    /** Where the phone was last known to be. Can be old: check `at` when it matters. */
    position: state === 'refused' ? null : last,
    /** Near enough to now to say "you are here". */
    fresh: state === 'allowed' && last !== null && Date.now() - last.at < 5 * 60_000 ? last : null,
  }
}

export const forgetPosition = () => store.remove(KEY)
