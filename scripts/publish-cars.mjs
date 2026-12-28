// Puts the drawn vehicle models where the app fetches them.
//
//   node scripts/publish-cars.mjs --local|--remote
//
// Reads `.car-models/code/` (made by scripts/car-models) and writes each file under
// its own version, then the list of them last, so the app never hears of a
// drawing before it is there. Files already published are left alone, and a run
// that was cut short carries on from the last part it finished.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
const sentFile = join(models, `sent${where}.json`)
const sent = new Set(existsSync(sentFile) ? JSON.parse(readFileSync(sentFile, 'utf8')) : [])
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
const waiting = upload.filter(({ key }) => !sent.has(key))
const PART = 400
for (let at = 0; at < waiting.length; at += PART) {
  const part = waiting.slice(at, at + PART)
  try {
    put(part)
  } catch {
    // Often only a dropped connection. A second failure is a real one.
    put(part)
  }
  for (const { key } of part) sent.add(key)
  writeFileSync(sentFile, JSON.stringify([...sent]))
}
const list = join(work, 'index.json')
writeFileSync(list, JSON.stringify(index))
put([{ key: 'cars/index.json', file: list }])
writeFileSync(done, JSON.stringify(index))
rmSync(sentFile, { force: true })
console.log(`${Object.keys(index).length} drawings, ${fresh} new`)
