// Writes src/ui/vehicles.generated.ts: one `require` for each painted vehicle.
// Metro bundles only what is named in full, so the list cannot be built at runtime.
//   node apps/mobile/scripts/gen-vehicles.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const assets = new URL('../assets/vehicles/', import.meta.url)
const sizes = JSON.parse(readFileSync(new URL('sizes.json', assets), 'utf8'))
const bodies = readdirSync(assets, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort()
const out = bodies.map((body) => {
  const paints = readdirSync(new URL(`${body}/`, assets))
    .filter((f) => f.endsWith('.webp'))
    .sort()
  return `  ${body}: {\n${paints
    .map((f) => `    ${f.slice(0, -5)}: require('../../assets/vehicles/${body}/${f}'),`)
    .join('\n')}\n  },`
})
writeFileSync(
  new URL('../src/ui/vehicles.generated.ts', import.meta.url),
  `// Written by scripts/gen-vehicles.mjs.\nexport const vehicleArt = {\n${out.join('\n')}\n} as const\n\nexport const foamArt = require('../../assets/vehicles/hatch-foam.webp') as number\n\nexport const vehicleSizes = ${JSON.stringify(sizes, null, 2)} as const\n`,
)
console.log(`${bodies.length} bodies`)
