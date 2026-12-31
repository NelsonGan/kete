// Writes src/ui/icons.generated.ts: the Phosphor icons the app uses, as paths.
//   pnpm --filter @kete/mobile icons
//
// Filled, like the symbols that light up on a dash. Bold outlines are only for
// arrows, plus, close and an unselected tab. Add a name here and run it again.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const FILL = `briefcase backspace bank battery-charging bell bell-ringing bug calculator
calendar-dots camera car-battery car-profile certificate chart-bar charging-station chat-circle
check-circle clock cloud-rain cloud-slash cloud-snow cloud-sun coffee coins copy crown-simple disc
drop drop-half-bottom engine envelope-simple fan file-text funnel garage gas-can gas-pump
gauge gear-six hand-soap house-simple identification-badge identification-card image info
letter-circle-p lightbulb lightning lock-simple map-pin microphone moon-stars mosque motorcycle
navigation-arrow path pause pencil-simple percent phone piggy-bank play plug-charging
question receipt road-horizon scan seal-check share-network shield-check shower sign-out
package paint-brush-broad arrows-vertical magic-wand shuffle sparkle squares-four star
steering-wheel storefront sun tag tire toilet trash users van warning warning-circle warning-octagon whatsapp-logo wind wrench hand-tap`.split(
  /\s+/,
)
const BOLD = `arrow-left arrow-up arrow-up-right arrows-clockwise caret-down caret-left caret-right
caret-up check crosshair-simple dots-six-vertical export gauge garage keyboard link
magnifying-glass map-pin plus receipt x arrow-counter-clockwise`.split(/\s+/)
/** Drawn for the design board to match: Phosphor has no windscreen wiper. */
const OWN = {
  'wiper-fill': readFileSync(new URL('../../../design/index.html', import.meta.url), 'utf8').match(
    /id="i-wiper-fill"[^>]*>([\s\S]*?)<\/symbol>/,
  )?.[1],
}

const core = fileURLToPath(new URL('../node_modules/@phosphor-icons/core', import.meta.url))
const missing = []
const lost = (name) => {
  missing.push(name)
  return ''
}
const paths = (svg) => [...svg.matchAll(/<path[^>]*?\bd="([^"]+)"/g)].map((m) => m[1]).join('')
const load = (weight, name) => {
  try {
    return paths(readFileSync(join(core, 'assets', weight, `${name}-${weight}.svg`), 'utf8'))
  } catch {
    missing.push(`${name}-${weight}`)
    return ''
  }
}
const icons = Object.fromEntries(
  [
    ...FILL.map((name) => [`${name}-fill`, load('fill', name)]),
    ...BOLD.map((name) => [`${name}-bold`, load('bold', name)]),
    ...Object.entries(OWN).map(([name, svg]) => [name, svg ? paths(svg) : lost(name)]),
  ]
    .filter(([, d]) => d)
    .sort(([a], [b]) => a.localeCompare(b)),
)
if (missing.length) {
  console.error('Not in Phosphor:', missing.join(', '))
  process.exitCode = 1
}
writeFileSync(
  new URL('../src/ui/icons.generated.ts', import.meta.url),
  `// Written by scripts/gen-icons.mjs. Phosphor Icons, MIT.\nexport const icons = {\n${Object.entries(
    icons,
  )
    .map(([name, d]) => `  '${name}': '${d}',`)
    .join('\n')}\n} as const\n\nexport type IconName = keyof typeof icons\n`,
)
console.log(`${Object.keys(icons).length} icons`)
