import { DISCORD_INVITE } from '@kete/shared'
import type { Copy } from '../copy/en.ts'
import { LANGUAGES, type Language, NAMES, ORIGIN } from '../site.ts'
import type { Assets } from './page.ts'
import { attribute, titleBanner } from './parts.ts'
import { STUDIO_LOGO } from './studio.ts'
import { panelColor } from './theme.ts'

/** Each is drawn for its size: a browser tab has 16 or 32 pixels, a search result 48 or 96. */
export const FAVICONS = [16, 32, 48, 96]
export const favicons = FAVICONS.map(
  (size) =>
    `<link rel="icon" href="/favicon-${size}.png" type="image/png" sizes="${size}x${size}">`,
).join('')

export const linked = (text: string, href: string) =>
  text.replace('<a>', `<a href="${href}" rel="noopener">`)

export const imageOf = (language: Language, assets: Assets) =>
  `${ORIGIN}${assets.url(`og/${language}.png`)}`

const others = (language: Language) => LANGUAGES.filter((l) => l !== language)

/** What every page has in its head. `path` is what follows the language in its address. */
export function head(
  language: Language,
  copy: Copy,
  assets: Assets,
  { title, description, path = '' }: { title: string; description: string; path?: string },
): string {
  const url = `${ORIGIN}/${language}/${path}`
  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${attribute(title)}</title>
<meta name="description" content="${attribute(description)}">
<link rel="canonical" href="${url}">
${LANGUAGES.map((l) => `<link rel="alternate" hreflang="${NAMES[l].region}" href="${ORIGIN}/${l}/${path}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${ORIGIN}/${path}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Kete">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${attribute(title)}">
<meta property="og:description" content="${attribute(description)}">
<meta property="og:image" content="${imageOf(language, assets)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${attribute(copy.heading)}">
<meta property="og:locale" content="${language}_MY">
${others(language)
  .map((l) => `<meta property="og:locale:alternate" content="${l}_MY">`)
  .join('\n')}
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${panelColor('light')}" media="(prefers-color-scheme:light)">
<meta name="theme-color" content="${panelColor('dark')}" media="(prefers-color-scheme:dark)">
${favicons}
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
${['KeteWide-SemiBold', 'KeteText-Regular'].map((f) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${assets.url(`fonts/${f}.woff2`)}">`).join('\n')}
<style>${assets.css}</style>`
}

export const top = (language: Language, copy: Copy, assets: Assets, path = ''): string =>
  `<header class="top">
<a href="/${language}/">${titleBanner(...assets.title)}</a>
<nav class="tongues" aria-label="${copy.languages}">${LANGUAGES.map((l) => `<a href="/${l}/${path}" hreflang="${NAMES[l].tag}" lang="${NAMES[l].tag}"${l === language ? ' aria-current="page"' : ''}><span aria-hidden="true">${NAMES[l].short}</span><span class="sr">${NAMES[l].full}</span></a>`).join('')}</nav>
</header>`

/** The LLP Act 2012, s.20(3), wants SSM's number beside the company's name on a website. */
const COMPANY = 'HelloTinkers PLT 202604003425 (LLP0048678-LGN)'

/**
 * Who makes Kete, and their other apps. RiceCal's and Money2Time's footers end the same
 * way. The apps' icons lie in a stack that a pointer or the keyboard spreads, with their
 * names (`.studio` in styles.css). A phone shows it spread.
 */
const studio = (copy: Copy): string =>
  `<div class="studio"><a href="https://hellotinkers.com" rel="noopener">${copy.foot.madeBy} ${STUDIO_LOGO}</a><div><span>${copy.foot.alsoByUs}</span>${[
    ['RiceCal', 'https://ricecal.app', 'ricecal'],
    ['Money2Time', 'https://money2time.com', 'money2time'],
  ]
    .map(
      ([name, href, icon]) =>
        `<a href="${href}" rel="noopener"><img src="/${icon}.webp" alt="" width="28" height="28" loading="lazy"><b>${name}</b></a>`,
    )
    .join('')}</div></div>`

export const foot = (language: Language, copy: Copy, path = ''): string =>
  `<footer class="wrap">
<nav aria-label="Kete"><a href="/privacy">${copy.foot.privacy}</a><a href="/terms">${copy.foot.terms}</a><a href="/${language}/contact/">${copy.write.title}</a><a href="${DISCORD_INVITE}" rel="noopener">Discord</a>${others(
    language,
  )
    .map(
      (l) =>
        `<a href="/${l}/${path}" hreflang="${NAMES[l].tag}" lang="${NAMES[l].tag}">${NAMES[l].full}</a>`,
    )
    .join('')}</nav>
<p class="company">© ${new Date().getFullYear()} ${COMPANY}</p>
${studio(copy)}
</footer>`
