import { SUPPORT_EMAIL } from '@kete/shared'

/** Where the site lives. Search engines are told this address whichever one they came by. */
export const ORIGIN = 'https://kete.my'
export const HELP = `mailto:${SUPPORT_EMAIL}`
export const LANGUAGES = ['en', 'ms', 'zh'] as const
export type Language = (typeof LANGUAGES)[number]

/** Each language as its own readers know it, in short and in full, and as the web writes it. */
export const NAMES: Record<Language, { short: string; full: string; tag: string; region: string }> =
  {
    en: { short: 'EN', full: 'English', tag: 'en', region: 'en-MY' },
    ms: { short: 'BM', full: 'Bahasa Malaysia', tag: 'ms', region: 'ms-MY' },
    zh: { short: '中文', full: '简体中文', tag: 'zh-Hans', region: 'zh-Hans-MY' },
  }
