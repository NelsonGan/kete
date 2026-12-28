import type { SpokenEntry } from './scan.ts'
import type { EntryKind } from './schema.ts'

/**
 * A sentence into an entry, on the phone: "full tank, RM60 at Shell Bangsar",
 * "cuci kereta 15 ringgit semalam".
 *
 * Rules and not a model, because what people say at a pump is short and always
 * about the same few things, and this answers at once with no signal. Whatever it
 * makes of it opens the ordinary form, filled in, for the driver to look over.
 */
const KINDS: [EntryKind, RegExp][] = [
  ['charge', /\b(charg\w*|cas(kan)?|kwh|dc fast)\b/],
  ['wash', /\b(wash\w*|cuci\w*|basuh\w*|snow ?wash|detailing|polish|wax)\b/],
  ['toll', /\b(toll?s?|plaza)\b/],
  ['parking', /\b(park\w*|parkir|letak kereta)\b/],
  [
    'care',
    /\b(service|servis|workshop|bengkel|oil|minyak hitam|tyres?|tayar|battery|bateri|brakes?|brek|wipers?|filter|penapis|repair\w*|baiki|chain|rantai|alignment|aircond?|spark plugs?|plug)\b/,
  ],
  ['cover', /\b(road ?tax|cukai jalan|insurance|insurans)\b/],
  [
    'fuel',
    /\b(fill\w*|full tank|fuel|petrol|diesel|ron ?9[57]|isi|minyak|penuh|lit(er|re|res|ers)?|litre|pump\w*)\b/,
  ],
]

const ITEMS: [string, RegExp][] = [
  ['engine_oil', /\b(engine oil|oil change|minyak hitam|minyak enjin|tukar minyak)\b/],
  ['oil_filter', /\b(oil filter|penapis minyak)\b/],
  ['cabin_filter', /\b(cabin filter|air ?con filter|penapis (kabin|aircond))\b/],
  ['air_filter', /\b(air filter|penapis udara)\b/],
  ['tyres', /\b(tyres?|tires?|tayar)\b/],
  ['battery', /\b(battery|bateri)\b/],
  ['brake_pads', /\b(brakes?|brake pads?|brek)\b/],
  ['wipers', /\b(wipers?)\b/],
  ['alignment', /\b(alignment|balancing)\b/],
  ['aircon', /\b(air ?cond?|aircond?)\b(?! filter)/],
  ['spark_plugs', /\b(spark plugs?|plug)\b/],
  ['chain_lube', /\b(chain|rantai)\b/],
]

const WASHES: [string, RegExp][] = [
  ['snow', /\bsnow\b/],
  ['jet', /\b(jet|self service)\b/],
  ['machine', /\b(machine|auto(matic)? wash|mesin)\b/],
  ['detailing', /\b(detailing|polish|coating)\b/],
  ['home', /\b(at home|myself|di rumah|sendiri)\b/],
]

const BRANDS = [
  'petronas',
  'shell',
  'petron',
  'bhp',
  'caltex',
  'five',
  'gentari',
  'chargev',
  'jomcharge',
  'tesla',
]

const number = (text: string) => Number(text.replace(/,/g, ''))

function spokenDate(text: string): number {
  if (
    /\b(the )?day before yesterday\b|\bkelmarin dulu\b|\b2 days ago\b|\bdua hari lepas\b/.test(text)
  )
    return 2
  if (/\b(yesterday|semalam|kelmarin|last night|malam tadi)\b/.test(text)) return 1
  const ago = /\b(\d{1,2}) (days? ago|hari (lepas|lalu))\b/.exec(text)
  return ago ? Number(ago[1]) : 0
}

/** Everything it could make out, or null when nothing in it is about a vehicle. */
export function parseSpoken(input: string): SpokenEntry | null {
  let text = ` ${input.toLowerCase().replace(/[‘’']/g, "'").replace(/\s+/g, ' ').trim()} `
  const days_ago = spokenDate(text)
  text = text.replace(/\b\d{1,2} (days? ago|hari (lepas|lalu))\b/g, ' ')

  const take = (pattern: RegExp): number | null => {
    const match = pattern.exec(text)
    if (!match) return null
    text = text.replace(match[0], ' ')
    return number((match[1] ?? match[2]) as string)
  }
  const NUMBER = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)'
  const grade = /\bron ?97\b|\b97\b(?! ?(km|ringgit))/.test(text)
    ? ('97' as const)
    : /\bdiesel\b/.test(text)
      ? ('diesel' as const)
      : /\bron ?95\b/.test(text)
        ? ('95' as const)
        : null
  text = text.replace(/\bron ?9[57]\b/g, ' ')
  const energy = take(new RegExp(`${NUMBER} ?(?:kwh|kilowatt[ -]?hours?)\\b`))
  const litres = take(new RegExp(`${NUMBER} ?(?:l|lit(?:er|re)s?|liter)\\b`))
  const odometer = take(new RegExp(`${NUMBER} ?(?:km|kilomet(?:er|re)s?)\\b`))
  const amount =
    take(new RegExp(`\\brm ?${NUMBER}`)) ??
    take(new RegExp(`${NUMBER} ?(?:ringgit|rm|bucks)\\b`)) ??
    null

  let kind = KINDS.find(([, pattern]) => pattern.test(text))?.[0] ?? null
  if (energy !== null) kind = 'charge'
  else if (litres !== null || (grade && kind !== 'care')) kind = 'fuel'
  const items = kind === 'care' ? ITEMS.filter(([, p]) => p.test(text)).map(([id]) => id) : []

  // A bare number is the money, if it is the only one left.
  const bare = amount === null ? [...text.matchAll(/(?<![\w.])(\d+(?:\.\d{1,2})?)(?![\w%])/g)] : []
  const paid = amount ?? (kind && bare.length === 1 ? Number(bare[0]?.[1]) : null)

  const brand = BRANDS.find((b) => text.includes(b)) ?? null
  const place =
    /\b(?:at|di|kat) (?!home|rumah)([a-z][\w' -]{2,40}?)(?= (?:for|yesterday|semalam|today|tadi|full|penuh)\b| *[,.]| *$)/.exec(
      text,
    )
  const merchant = place?.[1]?.trim() ?? brand
  if (!kind && paid === null && odometer === null) return null
  if (!kind && odometer !== null && paid === null) kind = 'odometer'
  return {
    kind,
    amount_sen: paid === null ? null : Math.round(paid * 100),
    litres_ml: litres === null ? null : Math.round(litres * 1000),
    energy_wh: energy === null ? null : Math.round(energy * 1000),
    full: /\b(full|penuh|to the top)\b/.test(text) ? true : null,
    grade,
    odometer_km: odometer === null ? null : Math.round(odometer),
    merchant: merchant ? merchant.replace(/\b\w/g, (c) => c.toUpperCase()) : null,
    days_ago,
    items,
    wash_type: kind === 'wash' ? (WASHES.find(([, p]) => p.test(text))?.[0] ?? 'hand') : null,
  }
}
