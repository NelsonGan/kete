/** Where the site lives. Search engines are told this address whichever one they came by. */
export const ORIGIN = 'https://kete.my'
export const HELP = 'https://github.com/NelsonGan/kete/issues'
export const LANGUAGES = ['en', 'ms'] as const
export type Language = (typeof LANGUAGES)[number]
