/** The languages kete.my is in. */
const LANGUAGES = ['en', 'ms', 'zh'] as const

/** The first of our languages in the browser's list. English when it names neither. */
export function languageOf(header: string | null): (typeof LANGUAGES)[number] {
  const wanted = (header ?? '')
    .split(',')
    .map((part) => {
      const [tag = '', ...options] = part.trim().toLowerCase().split(';')
      const q = options.map((o) => /^\s*q=([\d.]+)/.exec(o)?.[1]).find(Boolean)
      return { tag: tag.split('-')[0], q: q === undefined ? 1 : Number(q) }
    })
    .filter((l) => l.q > 0)
    .sort((a, b) => b.q - a.q)
  for (const { tag } of wanted) {
    const found = LANGUAGES.find((l) => l === tag)
    if (found) return found
  }
  return 'en'
}
