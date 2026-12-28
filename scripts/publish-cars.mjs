// Puts the drawn vehicle models where the app fetches them.
//
//   node scripts/publish-cars.mjs --local|--remote
//
// Reads `.car-models/code/` (made by scripts/car-models) and writes each file under
// its own version, then the list of them last, so the app never hears of a
// drawing before it is there. Files already published are left alone, and a run
// that was cut short carries on where it stopped.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const where = process.argv[2]
if (where !== '--local' && where !== '--remote') {
  console.error('usage: node scripts/publish-cars.mjs --local|--remote')
  process.exit(2)
}
const root = fileURLToPath(new URL('..', import.meta.url))
const models = join(root, '.car-models/code')
const done = join(models, `published${where}.json`)
const before = existsSync(done) ? JSON.parse(readFileSync(done, 'utf8')) : {}

const index = {}
const upload = []
let fresh = 0
for (const { look } of JSON.parse(readFileSync(join(models, 'index.json'), 'utf8'))) {
  const files = ['kcar', 'webp'].map((ext) => join(models, 'out', `${look}.${ext}`))
  if (!files.every(existsSync)) continue
  const hash = createHash('sha256')
  for (const file of files) hash.update(readFileSync(file))
  const version = hash.digest('hex').slice(0, 8)
  index[look] = version
  if (before[look] === version) continue
  fresh++
  for (const file of files) {
    upload.push({ key: `cars/${look}.${version}.${file.split('.').pop()}`, file })
  }
  // The small picture for lists goes by its drawing's version.
  const thumb = join(models, 'out', `${look}-thumb.webp`)
  if (existsSync(thumb)) upload.push({ key: `cars/${look}-thumb.${version}.webp`, file: thumb })
}

async function missing(files) {
  const lacking = []
  const queue = [...files]
  const ask = async () => {
    for (let one = queue.pop(); one; one = queue.pop()) {
      const reply = await fetch(`https://api.kete.my/${one.key}?${Date.now()}`, { method: 'HEAD' })
      if (reply.status !== 200) lacking.push(one)
    }
  }
  await Promise.all(Array.from({ length: 24 }, ask))
  return lacking
}

const work = mkdtempSync(join(tmpdir(), 'kete-cars-'))
const put = (list) => {
  const manifest = join(work, 'files.json')
  writeFileSync(manifest, JSON.stringify(list))
  execFileSync(
    'npx',
    ['wrangler', 'r2', 'bulk', 'put', 'kete-map', '--filename', manifest, where],
    {
      cwd: join(root, 'apps/cloudflare/workers/api'),
      stdio: 'inherit',
    },
  )
}
// Each file is named after what is in it, so one that is there needs no sending.
const waiting = where === '--local' ? upload : await missing(upload)
// Cloudflare takes 1,200 calls in five minutes, and stalls whoever sends more.
const PART = 1000
for (let at = 0; at < waiting.length; at += PART) {
  if (at && where === '--remote') await new Promise((go) => setTimeout(go, 300_000))
  put(waiting.slice(at, at + PART))
}
const list = join(work, 'index.json')
writeFileSync(list, JSON.stringify(index))
put([{ key: 'cars/index.json', file: list }])
writeFileSync(done, JSON.stringify(index))
console.log(`${Object.keys(index).length} drawings, ${fresh} new`)
