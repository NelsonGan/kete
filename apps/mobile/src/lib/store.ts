import { useCallback, useSyncExternalStore } from 'react'
import { createMMKV } from 'react-native-mmkv'

/**
 * Empties a store for good. MMKV forgets its keys but leaves the first page of the
 * file as it was, so that page is written over before it is let go.
 */
export function wipe(storage: ReturnType<typeof createMMKV>): void {
  storage.clearAll()
  storage.set('-', '-'.repeat(20_000))
  storage.clearAll()
}

/**
 * A small JSON store on the phone that React can subscribe to, after RiceCal's.
 *
 * What is read back is the object that was written, until it is written again, so
 * nothing under it re-renders for no reason. A phone with no room left throws from
 * MMKV: `set` lets that reach the caller, because a fill must not look saved when
 * it is not.
 */
export function createJsonStore<T>(id: string, parse: (stored: unknown) => T) {
  const storage = createMMKV({ id })
  const cache = new Map<string, T>()
  const listeners = new Set<() => void>()

  function get(key: string): T {
    if (cache.has(key)) return cache.get(key) as T
    let stored: unknown
    const raw = storage.getString(key)
    if (raw !== undefined) {
      try {
        stored = JSON.parse(raw)
      } catch {
        stored = undefined
      }
    }
    const value = parse(stored)
    cache.set(key, value)
    return value
  }

  function set(key: string, value: T): void {
    storage.set(key, JSON.stringify(value))
    cache.set(key, value)
    for (const listener of listeners) listener()
  }

  function remove(key: string): void {
    storage.remove(key)
    cache.delete(key)
    for (const listener of listeners) listener()
  }

  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }

  // biome-ignore lint/correctness/noComponentHookFactories: a store is made once, as its module loads
  function useValue(key: string): T {
    return useSyncExternalStore(
      subscribe,
      useCallback(() => get(key), [key]),
    )
  }

  return { get, set, remove, useValue }
}
