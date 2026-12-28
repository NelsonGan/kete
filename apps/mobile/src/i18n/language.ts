import { getLocales } from 'expo-localization'
import { useSyncExternalStore } from 'react'
import { createMMKV } from 'react-native-mmkv'

export const LANGUAGES = ['en', 'ms', 'zh'] as const
export type Language = (typeof LANGUAGES)[number]

const storage = createMMKV({ id: 'kete-language' })
const isLanguage = (value: unknown): value is Language => LANGUAGES.includes(value as Language)

/** The phone's language when it is one of ours. Everybody else gets English. */
function phoneLanguage(): Language {
  const code = getLocales()[0]?.languageCode
  return isLanguage(code) ? code : 'en'
}

let language: Language = (() => {
  const stored = storage.getString('language')
  return isLanguage(stored) ? stored : phoneLanguage()
})()
const listeners = new Set<() => void>()

export const currentLanguage = (): Language => language

export function chooseLanguage(next: Language): void {
  if (next === language) return
  language = next
  storage.set('language', next)
  for (const listener of listeners) listener()
}

export const onLanguageChange = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Re-renders whoever reads a date or a number name when the language changes. */
export const useLanguage = (): Language => useSyncExternalStore(onLanguageChange, currentLanguage)
