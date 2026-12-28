// Writes src/ui/icons.generated.ts: the Phosphor icons the app uses, as paths.
//   pnpm --filter @kete/mobile icons
//
// Filled, like the symbols that light up on a dash. Bold outlines are only for
// arrows, plus, close and an unselected tab. Add a name here and run it again.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const FILL =
  `apple-logo briefcase arrow-bend-up-right arrow-fat-up backspace bank battery-charging bell bell-ringing
calculator calendar-blank calendar-dots camera car car-battery car-profile certificate chart-bar charging-station
check-circle clock clock-countdown clock-counter-clockwise cloud-check cloud-rain cloud-slash cloud-snow cloud-sun
coffee coins crown-simple disc drop drop-half-bottom engine envelope-simple fan file-text flag-checkered funnel
garage gas-can gas-pump gauge gear-six globe-simple hand-coins hand-soap house-simple identification-badge
identification-card image info key letter-circle-p lightning link lock-simple magnifying-glass map-pin microphone moon-stars
mosque motorcycle navigation-arrow note-pencil nut paint-brush path pause pencil-simple percent phone piggy-bank play plug-charging
push-pin qr-code question receipt road-horizon scan scooter seal-check share-network shield-check shower sign-out signpost
sparkle speaker-high star steering-wheel storefront sun tag tire toilet trash truck user users van wallet warning
warning-circle warning-octagon whatsapp-logo wind wrench jeep taxi traffic-cone hand-tap speedometer`.split(
    /\s+/,
  )
const BOLD =
  `arrow-down arrow-left arrow-right arrow-u-down-left arrow-up arrow-up-right arrows-clockwise caret-down caret-left
caret-right caret-up check copy crosshair-simple dots-three dots-six-vertical export gauge garage google-logo keyboard link magnifying-glass map-pin
minus plus question receipt scan x`.split(/\s+/)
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
