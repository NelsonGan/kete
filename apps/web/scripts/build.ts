// Writes the site into dist/. `wrangler deploy` and `wrangler dev` run this first.
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'
import { PAINTS, SHAPES } from '@kete/shared'
import { build, transform } from 'esbuild'
import sharp from 'sharp'
import { iconSvg } from '../../cloudflare/workers/api/src/brand.ts'
import { copies } from '../src/copy/index.ts'
import { DOCUMENTS } from '../src/legal/index.ts'
import { type ListFile, type Picture, pack } from '../src/list.ts'
import { BORROWED, isBorrowed } from '../src/model.ts'
import { contactPage } from '../src/page/contact.ts'
import { FAVICONS } from '../src/page/frame.ts'
import { hold } from '../src/page/hold.ts'
import { legalPage } from '../src/page/legal.ts'
import { type Assets, lost, page } from '../src/page/page.ts'
import { themeCss } from '../src/page/theme.ts'
import { everyModel, makes } from '../src/rides.ts'
import { LANGUAGES, NAMES, ORIGIN } from '../src/site.ts'

const root = join(import.meta.dirname, '..')
const dist = join(root, 'dist')
rmSync(dist, { recursive: true, force: true })
mkdirSync(join(dist, '_a'), { recursive: true })

const put = (path: string, content: string | Uint8Array) => {
  mkdirSync(dirname(join(dist, path)), { recursive: true })
  writeFileSync(join(dist, path), content)
}

/** A file is served under a hash of what is in it, so it can be kept for good. */
const urls = new Map<string, string>()
const url = (path: string, made?: string | Uint8Array): string => {
  const known = urls.get(path)
  if (known) return known
  const content = made ?? readFileSync(join(root, 'public', path))
  const hash = createHash('sha256').update(content).digest('hex').slice(0, 8)
  const ext = extname(path)
  const name = `/_a/${path.replaceAll('/', '-').slice(0, -ext.length)}.${hash}${ext}`
  put(name, content)
  urls.set(path, name)
  return name
}

const { metafile } = await build({
  entryPoints: ['main', 'contact', 'visit'].map((name) => join(root, `src/client/${name}.ts`)),
  bundle: true,
  splitting: true,
  minify: true,
  format: 'esm',
  target: ['es2022', 'safari16.4'],
  outdir: join(dist, '_a'),
  entryNames: '[name].[hash]',
  chunkNames: '[name].[hash]',
  absWorkingDir: root,
  metafile: true,
})
const scriptOf = (name: string): string => {
  const made = Object.entries(metafile.outputs).find(([, o]) =>
    o.entryPoint?.endsWith(`client/${name}.ts`),
  )
  if (!made) throw new Error(`No ${name} script was built`)
  return made[0].replace(/^dist/, '')
}

/** The app icon, from the app. */
const icon = sharp(join(root, '../mobile/assets/icons/icon.png'))

// What stands in for a model with no 3D drawing: the app's own files, and for the bodies
// it has none for, the ones scripts/art.ts drew.
const shapes = {} as ListFile['shapes']
await Promise.all(
  [...new Set([...Object.values(SHAPES), ...BORROWED])].map(async (shape) => {
    const paints: Record<string, Picture> = {}
    shapes[shape] = { paints }
    const folder = isBorrowed(shape) ? 'public/shapes' : '../mobile/assets/vehicles'
    await Promise.all(
      Object.entries(PAINTS).map(async ([paint, hex]) => {
        const file = readFileSync(join(root, folder, shape, `${paint}.webp`))
        const small = await sharp(file).resize({ width: 176 }).webp({ quality: 72 }).toBuffer()
        paints[hex] = [
          url(`shape/${shape}-${paint}-s.webp`, small),
          url(`shape/${shape}-${paint}.webp`, file),
        ]
      }),
    )
  }),
)

const brand = (name: string) => url(name, readFileSync(join(root, '../mobile/assets/brand', name)))

const css = readFileSync(join(root, 'src/styles.css'), 'utf8').replace(
  /url\((fonts\/[^)]+)\)/g,
  (_, path: string) => `url(${url(path)})`,
)
const assets: Assets = {
  url,
  css: (await transform(themeCss() + css, { loader: 'css', minify: true })).code.trim(),
  script: scriptOf('main'),
  title: [brand('title.webp'), brand('title-night.webp')],
  icon: url('icon.webp', await icon.clone().resize(264).webp({ quality: 88 }).toBuffer()),
  list: url('vehicles.json', JSON.stringify({ ...pack(everyModel, makes), shapes })),
}

for (const language of LANGUAGES) {
  const copy = copies[language]
  put(`${language}/index.html`, page(language, copy, assets))
  put(`${language}/contact/index.html`, contactPage(language, copy, assets, scriptOf('contact')))
  for (const name of DOCUMENTS)
    put(
      `${language}/${name}/index.html`,
      legalPage(language, copy, assets, name, scriptOf('visit')),
    )
}
put('404.html', lost(assets))
// The API Worker's own pages ask for it by this name.
put('icon.svg', iconSvg(100))
put('apple-touch-icon.png', await icon.clone().resize(180).png().toBuffer())
for (const size of FAVICONS)
  put(`favicon-${size}.png`, readFileSync(join(root, `public/favicon-${size}.png`)))
// Search engines and old links know it by this name.
put('favicon.png', readFileSync(join(root, 'public/favicon-96.png')))
// The other apps, in the foot of every page.
for (const name of ['ricecal', 'money2time'])
  put(`${name}.webp`, readFileSync(join(root, `public/${name}.webp`)))
put('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`)
const PATHS = ['', 'contact/', ...DOCUMENTS.map((name) => `${name}/`)]
const entries = PATHS.flatMap((path) => {
  const links = [...LANGUAGES.map((l) => [NAMES[l].region, `/${l}/`]), ['x-default', '/']]
    .map(
      ([tag, start]) =>
        `<xhtml:link rel="alternate" hreflang="${tag}" href="${ORIGIN}${start}${path}"/>`,
    )
    .join('')
  return LANGUAGES.map((l) => `<url><loc>${ORIGIN}/${l}/${path}</loc>${links}</url>`)
})
put(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${entries.join('')}</urlset>\n`,
)
/** Where Google Analytics sends a visit. */
const GOOGLE =
  'https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com'
const held = createHash('sha256').update(hold(assets.script)).digest('base64')
put(
  '_headers',
  `/*
  Content-Security-Policy: default-src 'none'; script-src 'self' 'sha256-${held}' https://www.googletagmanager.com; style-src 'unsafe-inline'; img-src 'self' data: ${GOOGLE}; font-src 'self'; connect-src 'self' https://us.i.posthog.com ${GOOGLE}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  Referrer-Policy: strict-origin-when-cross-origin
  X-Content-Type-Options: nosniff
  Permissions-Policy: camera=(), geolocation=(), microphone=()
  Strict-Transport-Security: max-age=31536000
/_a/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
`,
)
for (const file of readdirSync(join(dist, '_a')).filter((f) => f.endsWith('.js')))
  console.log(file, readFileSync(join(dist, '_a', file)).length)
console.log('en/index.html', readFileSync(join(dist, 'en/index.html')).length)
