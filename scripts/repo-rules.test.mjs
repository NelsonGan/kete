import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import ts from 'typescript'

const root = join(import.meta.dirname, '..')
const read = (path) => readFileSync(join(root, path), 'utf8')
const files = execFileSync(
  'git',
  ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
  { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
)
  .split('\0')
  .filter((path) => path && existsSync(join(root, path)))
const workflows = files.filter((path) => /^\.github\/workflows\/.*\.ya?ml$/.test(path))

test('workflow syntax and action pins', () => {
  const lint = spawnSync('actionlint', ['-shellcheck=', ...workflows], {
    cwd: root,
    encoding: 'utf8',
  })
  // CI always installs and checksum-checks actionlint before running the tests.
  if (lint.error?.code !== 'ENOENT') assert.equal(lint.status, 0, lint.stdout + lint.stderr)
  const pins = new Map([
    ['pnpm/action-setup', 'b906affcce14559ad1aafd4ab0e942779e9f58b1'],
    ['expo/expo-github-action', '9da89d3617bb88139671bad31b09c65714c2ee06'],
    ['maxim-lobanov/setup-xcode', 'ed7a3b1fda3918c0306d1b724322adc0b8cc0a90'],
  ])
  for (const file of workflows) {
    for (const [, ref] of read(file).matchAll(/^\s*(?:- )?uses:\s+(\S+)/gm)) {
      if (ref.startsWith('./')) continue
      const [action, version] = ref.split('@')
      if (pins.has(action)) assert.equal(version, pins.get(action), file)
      else assert.match(version ?? '', /^[a-f0-9]{40}$/, ref)
    }
  }
  const rules = read('.github/workflows/repo-rules.yml')
  assert.match(rules, /ACTIONLINT_VERSION: 1\.7\.12\b/)
  assert.match(
    rules,
    /ACTIONLINT_SHA256: 8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8/,
  )
  assert.match(rules, /sha256sum -c -/)
})

test('a merge builds for both stores, OTA goes through beta and the soak', () => {
  const deploy = read('.github/workflows/deploy.yml')
  assert.doesNotMatch(deploy, /^ {2}schedule:/m)
  assert.match(
    deploy,
    /store_plan:\s+if: >-\s+\(github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'\)\s+\|\| \(github\.event_name == 'workflow_dispatch' && inputs\.profile == 'production'\)/,
  )
  // Only main reaches a store, and only after every check on the commit has passed.
  assert.match(
    deploy,
    /name: Verify branch\s+if: github\.ref != 'refs\/heads\/main' && env\.WILL_SUBMIT == 'true'/,
  )
  const checks = /check: \[([^\]]+)\]/.exec(deploy)?.[1].replaceAll('"', '').split(', ') ?? []
  assert.ok(checks.length > 0)
  assert.equal(/wait-for-jobs\.sh (.*)/.exec(deploy)?.[1], `${checks.join(' ')} "rules / rules"`)
  assert.match(deploy, /wait-for-jobs\.sh[\s\S]*?wait-for-backend\.sh[\s\S]*?name: Submit build/)
  assert.match(deploy, /platform:"ios"[^}]*profile:"production"/)
  assert.match(deploy, /platform:"android"[^}]*profile:"production"/)
  assert.match(deploy, /WILL_SUBMIT: \$\{\{ github\.event_name == 'push' \|\| inputs\.submit \}\}/)
  assert.match(
    deploy,
    /register:[\s\S]*?always\(\) && needs\.store_plan\.result == 'success'[\s\S]*?\(github\.event_name == 'push' \|\| \(inputs\.profile == 'production' && inputs\.submit\)\)\s+&& github\.ref == 'refs\/heads\/main'/,
  )
  // An older merge must not build on top of a newer one.
  assert.match(
    deploy,
    /id: newer\s+if: env\.WILL_SUBMIT == 'true'[\s\S]*?newer-app-change\.sh "\$GITHUB_SHA"[\s\S]*?name: Build app\s+id: build\s+if: steps\.newer\.outputs\.commit == ''/,
  )
  // A merge submits by itself, so it must never reach further than the testers.
  assert.deepEqual(JSON.parse(read('apps/mobile/eas.json')).submit.production.android, {
    track: 'internal',
    releaseStatus: 'completed',
  })
  assert.match(deploy, /plan:\s+name: Release · Plan\s+needs: \[checks, rules\]/)
  assert.match(
    deploy,
    /CHANNEL: beta[\s\S]*?handoff:[\s\S]*?needs: \[plan, beta\][\s\S]*?gh workflow run ota-promote\.yml/,
  )
  // The hour has a run of its own: GitHub cannot re-run a dropped store build while its run
  // is still going (retry-unstarted-builds.yml).
  assert.doesNotMatch(deploy, /ota-soak|ota-promote\.sh/)
  assert.match(
    read('.github/workflows/ota-promote.yml'),
    /environment: ota-soak[\s\S]*?needs: soak\s+environment: ota\s[\s\S]*?ota-promote\.sh/,
  )
  for (const file of workflows)
    if (!file.endsWith('/deploy.yml'))
      assert.doesNotMatch(read(file), /hot-updater(?:\/dist\/index\.mjs)? deploy\b|eas submit\b/)
  // A change to the website is not a change to the app, and must not reach phones.
  const notApp = new RegExp(/NON_APP_PATHS: '([^']+)'/.exec(deploy)?.[1] ?? '^$')
  for (const path of ['apps/web/src/copy/en.ts', 'apps/cloudflare/workers/api/src/index.ts'])
    assert.match(path, notApp)
  for (const path of ['apps/mobile/src/theme/tokens.ts', 'packages/shared/src/fuel.ts'])
    assert.doesNotMatch(path, notApp)
  const backend = read('.github/workflows/cloudflare.yml')
  assert.match(backend, /deploy:\s+needs: schema/)
  assert.match(backend, /for worker in jobs ota api;[\s\S]*working-directory: apps\/web/)
})

test('Claude and Codex share one skills directory', () => {
  const link = join(root, '.claude/skills')
  const stat = lstatSync(link, { throwIfNoEntry: false })
  if (!stat) return
  assert.ok(stat.isSymbolicLink())
  assert.equal(readlinkSync(link), '../.agents/skills')
  assert.ok(existsSync(link))
})

test('private files, credentials, local paths and store IDs stay out of git', () => {
  for (const path of files) {
    assert.doesNotMatch(
      path,
      /(^|\/)(?:\.secrets|\.github\/pr-assets|\.dev\.vars(?:\..*)?|\.env(?:\.(?!example$).*)?)(?:\/|$)|\.(?:p8|p12|jks|keystore|mobileprovision|key)$/i,
    )
    if (
      !/\.(?:[cm]?[jt]sx?|jsonc?|ya?ml|md|sh|swift|sql|pem|patch|toml|env|txt)$/.test(path) ||
      path.endsWith('.generated.ts')
    )
      continue
    const source = read(path)
    assert.ok(
      !/-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|\b(?:gh[pousr]_|github_pat_|sk_live_|phx_)[\w-]{20,}|\bAKIA[A-Z0-9]{16}\b/.test(
        source,
      ),
      path,
    )
    assert.ok(!/\/(?:Users|home)\/[\w.-]+\/|[a-z]:\\Users\\[\w.-]+\\/i.test(source), path)
    assert.ok(
      !/\b(?:ascAppId|APPSTORE_APP_ID)["']?\s*[:=]\s*["']?\d+|apps\.apple\.com\/(?:\w+\/)?app\/(?:kete[^/\s]*\/)?id\d+/.test(
        source,
      ),
      path,
    )
    // Lockfile deprecation notices can include a package maintainer's contact.
    if (path === 'pnpm-lock.yaml') continue
    assert.ok(
      !/\b[\w.+-]+@(?!example\.|kete\.my\b|[\w.-]+\.(?:invalid|test)\b)[\w-]+(?:\.[a-zA-Z]{2,})+\b/.test(
        source,
      ),
      path,
    )
  }
})

const mobile = files.filter(
  (p) => /^apps\/mobile\/(?:src|app)\/.*\.(?:tsx?|json)$/.test(p) && !p.includes('.test.'),
)
const parse = (path) => ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true)
function visit(node, fn) {
  fn(node)
  ts.forEachChild(node, (child) => visit(child, fn))
}

test('copy has matching files and nested keys in every language', () => {
  function keys(locale) {
    const result = []
    for (const path of mobile) {
      const prefix = `apps/mobile/src/i18n/${locale}`
      if (!path.startsWith(`${prefix}/`) && !path.startsWith(`${prefix}.`)) continue
      const suffix = path.slice(prefix.length)
      result.push(suffix)
      const source = read(path)
      assert.ok(!source.includes('\u2014'), path)
      if (path.endsWith('.json')) {
        function collect(value, key) {
          result.push(key)
          if (value && typeof value === 'object')
            for (const [k, v] of Object.entries(value)) collect(v, `${key}.${k}`)
        }
        collect(JSON.parse(source), suffix)
      } else {
        visit(parse(path), (node) => {
          if (!ts.isPropertyAssignment(node) && !ts.isMethodDeclaration(node)) return
          const names = []
          for (let p = node; p; p = p.parent)
            if (ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p))
              names.unshift(p.name.text ?? p.name.getText())
          result.push([suffix, ...names].join('.'))
        })
      }
    }
    return result.sort()
  }
  const english = keys('en')
  for (const key of english) {
    if (key.endsWith('_other')) assert.ok(english.includes(key.replace(/_other$/, '_one')), key)
    if (key.endsWith('_one')) assert.ok(english.includes(key.replace(/_one$/, '_other')), key)
  }
  const translated = english.filter((key) => !key.endsWith('_one'))
  assert.deepEqual(translated, keys('ms'))
  assert.deepEqual(translated, keys('zh'))
})

// Plugins write the same phone setting, and one that says `false` takes the permission
// away from the others: the store build then closes, or never listens.
test('plugins agree on every permission they share', () => {
  const said = {}
  for (const plugin of JSON.parse(read('apps/mobile/app.json')).expo.plugins) {
    if (!Array.isArray(plugin)) continue
    for (const [key, value] of Object.entries(plugin[1] ?? {}))
      if (key.endsWith('Permission')) {
        said[key] ??= value
        assert.equal(value, said[key], `${plugin[0]}: ${key}`)
      }
  }
  assert.equal(typeof said.microphonePermission, 'string')
})

test('README analytics tables match literal app events', () => {
  if (!files.includes('README.md')) return
  const section = read('README.md').match(
    /^## Analytics\b[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m,
  )?.[1]
  if (!section) return
  const events = new Set()
  for (const path of mobile) {
    visit(parse(path), (node) => {
      if (
        !ts.isCallExpression(node) ||
        !/(?:^|\.)(?:track|trackEvent|capture)$/.test(node.expression.getText())
      )
        return
      const name = node.arguments[0]
      if (name && ts.isStringLiteralLike(name)) events.add(name.text)
    })
  }
  const documented = new Set()
  for (const table of section.split(/\n\s*\n/)) {
    if (!/^\|\s*Event\b/im.test(table)) continue
    for (const [, name] of table.matchAll(/^\|\s*`([^`\n]+)`\s*\|/gm)) documented.add(name)
  }
  if (events.size || documented.size) assert.deepEqual(events, documented)
})

test('an empty store registry skips both platforms and an unreadable registry fails', (t) => {
  const work = mkdtempSync(join(tmpdir(), 'kete-release-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))
  const output = join(work, 'outputs')
  const lookup = join(work, 'npx')
  const run = () =>
    spawnSync('bash', ['.github/scripts/release-plan.sh', 'push', 'all'], {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${work}:${process.env.PATH}`,
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: '',
      },
    })
  writeFileSync(
    lookup,
    `#!/bin/sh
printf '{"channel":"production","platform":"%s","nativeBuild":null}\\n' "$6"
`,
    { mode: 0o700 },
  )
  const empty = run()
  assert.equal(empty.status, 0, empty.stderr)
  assert.match(empty.stdout, /::notice::No update for ios/)
  assert.match(empty.stdout, /::notice::No update for android/)
  assert.equal(readFileSync(output, 'utf8'), 'ota=\nupdates=\nversion=\n')
  writeFileSync(lookup, '#!/bin/sh\nexit 1\n')
  assert.notEqual(run().status, 0)
})
