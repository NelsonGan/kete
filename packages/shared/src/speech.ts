import { SERVICE } from './care.ts'
import type { SpokenEntry } from './scan.ts'
import type { EntryKind } from './schema.ts'

/**
 * A sentence into an entry, on the phone: "full tank, RM60 at Shell Bangsar",
 * "cuci kereta 15 ringgit semalam", "昨天打满油六十块".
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

/**
 * Chinese has no spaces to find a word by, so it is put into the words the rules
 * already know. Longer phrases first: 打满油 is a full tank before it is a fill.
 */
const CHINESE: [RegExp, string][] = [
  [/大前天/g, '3 days ago'],
  [/前天/g, 'day before yesterday'],
  [/昨天|昨晚|昨日/g, 'yesterday'],
  [/天前/g, 'days ago'],
  [/(打满|加满|充满)油?|满油/g, 'full tank'],
  [/泡沫洗车|雪花洗车/g, 'snow wash'],
  [/自助洗车/g, 'jet wash'],
  [/机器洗车?/g, 'machine wash'],
  [/自己洗车?/g, 'wash myself'],
  [/洗了?车|冲车|手洗/g, 'wash'],
  [/打蜡|汽车美容/g, 'detailing'],
  [/过路费|收费站|大道/g, 'toll'],
  [/停车费?|泊车/g, 'parking'],
  [/充了?电/g, 'charge'],
  [/黑油|引擎油|机油/g, 'engine oil'],
  [/轮胎|车胎/g, 'tyres'],
  [/电池|霸王/g, 'battery'],
  [/刹车|煞车/g, 'brakes'],
  [/雨刷/g, 'wipers'],
  [/冷气/g, 'aircond'],
  [/火花塞/g, 'spark plugs'],
  [/链条/g, 'chain'],
  [/保养/g, 'service'],
  [/维修|修车|车厂/g, 'workshop'],
  [/路税/g, 'road tax'],
  [/保险/g, 'insurance'],
  [/柴油/g, 'diesel'],
  [/打了?油|加了?油|添了?油|汽油/g, 'fuel'],
  [/公升|升/g, 'litres'],
  [/公里/g, 'km'],
  [/度电?/g, 'kwh'],
  [/块钱?|令吉|马币|零吉/g, 'ringgit'],
]
const DIGITS = '零一二三四五六七八九'
const UNITS: Record<string, number> = { 十: 10, 百: 100, 千: 1000, 万: 10000 }

/** 六十, 一百二十五 and 两千, as far as a pump or an odometer goes. */
function chineseNumber(text: string): number {
  let total = 0
  let section = 0
  let digit = 0
  for (const letter of text.replace(/两/g, '二')) {
    const unit = UNITS[letter]
    if (unit === undefined) digit = DIGITS.indexOf(letter)
    else if (unit === 10000) {
      total = (section + digit) * unit
      section = digit = 0
    } else {
      section += (digit || 1) * unit
      digit = 0
    }
  }
  return total + section + digit
}

function fromChinese(text: string): string {
  if (!/[\u4e00-\u9fff]/.test(text)) return text
  // Only a number with something counted after it: 三 is also in people's names.
  const counted = text.replace(
    /[零一二两三四五六七八九十百千万]+(?=块|令吉|马币|零吉|公升|升|公里|度|天前)/g,
    (n) => String(chineseNumber(n)),
  )
  return CHINESE.reduce((all, [from, to]) => all.replace(from, ` ${to} `), counted)
}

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
  let text = ` ${fromChinese(input.toLowerCase()).replace(/[‘’']/g, "'").replace(/\s+/g, ' ').trim()} `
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
  // "Aircond service" is the air-con. With no part named, it is the service itself.
  if (kind === 'care' && items.length === 0 && /\b(service|servis)\b/.test(text)) {
    items.push(SERVICE)
  }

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
