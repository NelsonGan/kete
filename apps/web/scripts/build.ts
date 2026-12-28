// Writes the site into dist/. `wrangler deploy` and `wrangler dev` run this first.
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'
import { build, transform } from 'esbuild'
import { en } from '../src/copy/en.ts'
import { ms } from '../src/copy/ms.ts'
import { type Assets, lost, page } from '../src/page/page.ts'
import { appIcon } from '../src/page/parts.ts'
import { themeCss } from '../src/page/theme.ts'
import { type Language, ORIGIN } from '../src/site.ts'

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
const url = (path: string): string => {
  const known = urls.get(path)
  if (known) return known
  const content = readFileSync(join(root, 'public', path))
  const hash = createHash('sha256').update(content).digest('hex').slice(0, 8)
  const ext = extname(path)
  const name = `/_a/${path.replaceAll('/', '-').slice(0, -ext.length)}.${hash}${ext}`
  put(name, content)
  urls.set(path, name)
  return name
}

const { metafile } = await build({
  entryPoints: [join(root, 'src/client/main.ts')],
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
const script = Object.entries(metafile.outputs).find(([, o]) => o.entryPoint?.endsWith('main.ts'))
if (!script) throw new Error('No script was built')

const css = readFileSync(join(root, 'src/styles.css'), 'utf8').replace(
  /url\((fonts\/[^)]+)\)/g,
  (_, path: string) => `url(${url(path)})`,
)
const assets: Assets = {
  url,
  css: (await transform(themeCss() + css, { loader: 'css', minify: true })).code.trim(),
  script: script[0].replace(/^dist/, ''),
}

const languages: [Language, typeof en][] = [
  ['en', en],
  ['ms', ms],
]
for (const [language, copy] of languages)
  put(`${language}/index.html`, page(language, copy, assets))
put('404.html', lost(assets))
put('icon.svg', appIcon())
cpSync(join(root, 'public/apple-touch-icon.png'), join(dist, 'apple-touch-icon.png'))
put('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`)
const links = `<xhtml:link rel="alternate" hreflang="en-MY" href="${ORIGIN}/en/"/><xhtml:link rel="alternate" hreflang="ms-MY" href="${ORIGIN}/ms/"/><xhtml:link rel="alternate" hreflang="x-default" href="${ORIGIN}/"/>`
put(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${languages.map(([l]) => `<url><loc>${ORIGIN}/${l}/</loc>${links}</url>`).join('')}</urlset>\n`,
)
put(
  '_headers',
  `/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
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
