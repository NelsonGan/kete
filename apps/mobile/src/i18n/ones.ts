type Words = { [key: string]: string | Words }

/**
 * Malay and Chinese say one thing and many the same way, so their files only have
 * `_other`. Hermes has no `Intl.PluralRules`, and without it i18next asks every
 * language for `_one`, does not find it, and falls back to English in mid sentence.
 */
export function withOnes<T extends Words>(words: T): T {
  const all: Words = {}
  for (const [key, value] of Object.entries(words)) {
    if (typeof value !== 'string') {
      all[key] = withOnes(value)
      continue
    }
    all[key] = value
    if (key.endsWith('_other')) all[key.replace(/_other$/, '_one')] = value
  }
  return all as T
}
