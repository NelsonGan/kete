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
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
const work = mkdtempSync(join(tmpdir(), 'kete-cars-'))

const index = {}
const files = []
for (const { look } of JSON.parse(readFileSync(join(models, 'index.json'), 'utf8'))) {
  const parts = [`${look}.kcar`, `${look}.webp`, `${look}-thumb.webp`]
  if (!parts.every((part) => existsSync(join(models, 'out', part)))) {
    console.warn(`${look} is not finished, and is left as it was`)
    if (before[look]) index[look] = before[look]
    continue
  }
  // A build may go on while this sends, so what is named and sent is a copy.
  const hash = createHash('sha256')
  for (const part of parts) {
    copyFileSync(join(models, 'out', part), join(work, part))
    hash.update(readFileSync(join(work, part)))
  }
  const version = hash.digest('hex').slice(0, 8)
  index[look] = version
  if (where === '--local' && before[look] === version) continue
  for (const part of parts) {
    const [name, ext] = part.split('.')
    files.push({ key: `cars/${name}.${version}.${ext}`, file: join(work, part) })
  }
}

/** Which of these are not there yet. Any answer but yes or no stops the run. */
async function missing(all) {
  const lacking = []
  const queue = [...all]
  const ask = async () => {
    for (let one = queue.pop(); one; one = queue.pop()) {
      for (let tries = 1; ; tries++) {
        const reply = await fetch(`https://api.kete.my/${one.key}`, { method: 'HEAD' }).catch(
          (error) => ({ status: error.message }),
        )
        if (reply.status === 200) break
        if (reply.status === 404) {
          lacking.push(one)
          break
        }
        if (tries === 5) throw new Error(`${one.key}: ${reply.status}`)
        await new Promise((go) => setTimeout(go, 2000 * tries))
      }
    }
  }
  await Promise.all(Array.from({ length: 24 }, ask))
  return lacking
}

const api = { cwd: join(root, 'apps/cloudflare/workers/api') }
/** What is on this machine goes through Wrangler in one go. */
const lay = (list) => {
  const manifest = join(work, 'files.json')
  writeFileSync(manifest, JSON.stringify(list))
  const args = ['wrangler', 'r2', 'bulk', 'put', 'kete-map', '--force', '--local']
  execFileSync('npx', [...args, '--filename', manifest], { ...api, stdio: 'inherit' })
}
const TYPES = { json: 'application/json', webp: 'image/webp' }
/**
 * Sends to R2 one file at a time. Wrangler drops all it has left at the first refusal,
 * and R2 refuses one now and then. Cloudflare takes 1,200 calls in five minutes from
 * the whole account, so this keeps to three a second.
 */
async function send(list) {
  const ask = (...args) => execFileSync('npx', ['wrangler', ...args], { ...api, encoding: 'utf8' })
  const { accounts } = JSON.parse(ask('whoami', '--json'))
  const account = accounts[0].id
  const token = () => JSON.parse(ask('auth', 'token', '--json')).token
  let key = token()
  const from = `https://api.cloudflare.com/client/v4/accounts/${account}/r2/buckets/kete-map/objects`
  const queue = [...list]
  let next = Date.now()
  let sent = 0
  const worker = async () => {
    for (let one = queue.shift(); one; one = queue.shift()) {
      for (let tries = 1; ; tries++) {
        next = Math.max(next + 334, Date.now())
        await new Promise((go) => setTimeout(go, next - Date.now()))
        const reply = await fetch(`${from}/${one.key}`, {
          method: 'PUT',
          headers: {
            authorization: `Bearer ${key}`,
            'content-type': TYPES[one.key.split('.').pop()] ?? 'application/octet-stream',
          },
          body: readFileSync(one.file),
        }).catch((error) => ({ status: error.message }))
        if (reply.status === 200) break
        if (tries === 8) throw new Error(`${one.key}: ${reply.status}`)
        // It lasts an hour, and sending everything can take half of that.
        if (reply.status === 401) key = token()
        await new Promise((go) => setTimeout(go, reply.status === 429 ? 60_000 : 2000 * tries))
      }
      if (++sent % 100 === 0) console.log(`${sent} of ${list.length}`)
    }
  }
  await Promise.all(Array.from({ length: 12 }, worker))
}
const put = where === '--local' ? lay : send
// Each file is named after what is in it, so one that is there needs no sending.
const waiting = where === '--local' ? files : await missing(files)
console.log(`${waiting.length} files to send`)
if (waiting.length) await put(waiting)
const list = join(work, 'index.json')
writeFileSync(list, JSON.stringify(index))
await put([{ key: 'cars/index.json', file: list }])
writeFileSync(done, JSON.stringify(index))
rmSync(work, { recursive: true })
console.log(`${Object.keys(index).length} drawings`)
