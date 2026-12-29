import { reference } from '@kete/data'
import { DISCORD_INVITE, formatKm, formatRm, PAINTS, type Paint } from '@kete/shared'
import type { Copy } from '../copy/en.ts'
import { pack, unpack, usualYear } from '../list.ts'
import { KM, monthOfDriving, needleAt, scaleOf, suppliesFor, vehicleHeight } from '../model.ts'
import { builtRates, jobs, makes, quick, rides, thisYear } from '../rides.ts'
import { HELP, LANGUAGES, type Language, NAMES, ORIGIN } from '../site.ts'
import { blank, fill, pumpWords, type Spoken, wordsFor } from '../text.ts'
import { hold } from './hold.ts'
import {
  attribute,
  barcode,
  DISCORD,
  dial,
  icon,
  logo,
  plate,
  stores,
  titleBanner,
} from './parts.ts'
import { panelColor } from './theme.ts'

/** With only their own brands, or the page would carry the names of all of them. */
const packed = pack(
  quick,
  makes.filter((m) => quick.some(({ model }) => model.make === m.id)),
)
const list = unpack(packed)

/** A row of chips. Hidden when there is only one thing to choose. */
const choice = (name: string, legend: string, all: (string | number)[], on: string | number) =>
  `<fieldset class="choice" data-choice="${name}"${all.length > 1 ? '' : ' hidden'}><legend>${legend}</legend><div class="chips">${all
    .map(
      (value) =>
        `<label><input type="radio" name="${name}" value="${value}"${value === on ? ' checked' : ''}><span>${value}</span></label>`,
    )
    .join('')}</div></fieldset>`

export interface Assets {
  /** The address of a file in `public/`, with its hash in it. */
  url(path: string): string
  css: string
  script: string
  /** The app icon and the name, by day and by night. */
  title: [day: string, night: string]
  /** The app icon, square. */
  icon: string
  /** Every model there is, fetched when the picker is opened. */
  list: string
}

/** Each is drawn for its size: a browser tab has 16 or 32 pixels, a search result 48 or 96. */
export const FAVICONS = [16, 32, 48, 96]
const favicons = FAVICONS.map(
  (size) =>
    `<link rel="icon" href="/favicon-${size}.png" type="image/png" sizes="${size}x${size}">`,
).join('')

const DATA_GOV = 'https://data.gov.my/data-catalogue/fuelprice'
const linked = (text: string, href: string) =>
  text.replace('<a>', `<a href="${href}" rel="noopener">`)

export function page(language: Language, copy: Copy, assets: Assets): string {
  const others = LANGUAGES.filter((l) => l !== language)
  const ride = rides[0]
  if (!ride) throw new Error('No vehicles')
  const supply = suppliesFor(ride)[0] ?? 'budi'
  const years = list.years(ride.id, thisYear)
  const year = usualYear(years) ?? thisYear
  const start = { km: KM.start, supply, plate: ride.plate }
  const month = monthOfDriving(ride, start, builtRates, jobs)
  const spoken: Spoken = {
    dial: copy.dial,
    receipt: copy.receipt,
    pump: copy.pump,
    months: copy.months,
    date: copy.date,
    sen: copy.sen,
  }
  const words = {
    ...wordsFor(ride, start, month, builtRates.quotaLitres, spoken),
    ...pumpWords(builtRates.week, spoken),
  }
  const t = (id: string, tag = 'span', attrs = ''): string =>
    `<${tag} data-t="${id}"${attrs}>${words[id] ?? ''}</${tag}>`
  const car = (look: string, size: string) => assets.url(`cars/${look}-${size}.webp`)
  const url = `${ORIGIN}/${language}/`
  const image = `${ORIGIN}${assets.url(`og/${language}.png`)}`
  const { dial: d, rig, receipt: r } = copy

  const structured = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${ORIGIN}/#site`,
        name: 'Kete',
        alternateName: 'Kete app',
        url: `${ORIGIN}/`,
        inLanguage: LANGUAGES.map((l) => NAMES[l].region),
      },
      {
        '@type': 'MobileApplication',
        name: 'Kete',
        alternateName: 'Kete app',
        description: copy.description,
        url,
        image,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'iOS, Android',
        inLanguage: LANGUAGES.map((l) => NAMES[l].region),
        countriesSupported: 'MY',
      },
    ],
  }

  // `</` would end the script, and the only text in here that is not ours is JSON's own.
  const json = (value: unknown) => JSON.stringify(value).replaceAll('</', '<\\/')

  const line = (title: string, value: string, detail = '', attrs = '') =>
    `<div${attrs}><dt>${title}${detail && `<small>${detail}</small>`}</dt><dd>${value}</dd></div>`
  const empty = blank(r.yours)

  return `<!doctype html>
<html lang="${NAMES[language].tag}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${attribute(copy.title)}</title>
<meta name="description" content="${attribute(copy.description)}">
<link rel="canonical" href="${url}">
${LANGUAGES.map((l) => `<link rel="alternate" hreflang="${NAMES[l].region}" href="${ORIGIN}/${l}/">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${ORIGIN}/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Kete">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${attribute(copy.title)}">
<meta property="og:description" content="${attribute(copy.description)}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${attribute(copy.heading)}">
<meta property="og:locale" content="${language}_MY">
${others.map((l) => `<meta property="og:locale:alternate" content="${l}_MY">`).join('\n')}
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${panelColor('light')}" media="(prefers-color-scheme:light)">
<meta name="theme-color" content="${panelColor('dark')}" media="(prefers-color-scheme:dark)">
${favicons}
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
${['KeteWide-SemiBold', 'KeteText-Regular'].map((f) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${assets.url(`fonts/${f}.woff2`)}">`).join('\n')}
<style>${assets.css}</style>
<script>${hold(assets.script)}</script>
<script type="application/ld+json">${json(structured)}</script>
</head>
<body>
<a class="skip" href="#main">${copy.skip}</a>
<div class="hero" data-face="${ride.face}">
<header class="top">
<a href="/${language}/">${titleBanner(...assets.title)}</a>
<nav class="tongues" aria-label="${copy.languages}">${LANGUAGES.map((l) => `<a href="/${l}/" hreflang="${NAMES[l].tag}" lang="${NAMES[l].tag}"${l === language ? ' aria-current="page"' : ''}><span aria-hidden="true">${NAMES[l].short}</span><span class="sr">${NAMES[l].full}</span></a>`).join('')}</nav>
</header>
<main id="main" tabindex="-1" class="ride">
<div class="words">
<h1>${copy.heading}</h1>
<p class="lede">${copy.lede}</p>
${stores(copy.storeLines, copy.storeBadge)}
</div>
<section class="gauge" aria-label="${attribute(copy.heading)}">
<label class="tag">${plate(`<span class="letters"><span data-plate>${ride.plate}</span><input id="plate" type="text" value="${ride.plate}" maxlength="14" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" aria-label="${d.plate}"></span>`)}<span class="hint">${icon('pencil-simple-fill')}${d.plateHint}</span></label>
${t('label', 'p', ' class="label"')}
<p class="number"><small>RM</small>${t('rm')}${t('sen', 'small')}</p>
<div class="face">
${dial(
  needleAt(ride, month),
  [1, 2].map((n) => `RM${(scaleOf(ride.kind) * n) / 300}`),
)}
<div class="stage" style="--w:${ride.width};--a:${ride.aspect}" tabindex="0" role="slider" aria-label="${d.turn}" aria-valuemin="-180" aria-valuemax="180" aria-valuenow="0">
<img src="${car(ride.look, '640')}" srcset="${car(ride.look, '640')} 640w, ${car(ride.look, '1000')} 1000w" sizes="(min-width:1000px) 530px, 78vw" width="1000" height="${vehicleHeight(ride)}" alt="" fetchpriority="high">
<canvas hidden></canvas>
</div>
</div>
<p class="turn">${icon('arrows-clockwise-bold')}${d.turn}</p>
<div class="reach">
<p><label for="km">${d.km}</label>${t('km', 'b')}</p>
<div class="ruler"><input id="km" type="range" autocomplete="off" min="${KM.min}" max="${KM.max}" step="${KM.step}" value="${KM.start}" aria-valuetext="${fill(d.spoken, { km: formatKm(KM.start), amount: formatRm(month.energySen) })}"><div class="track" tabindex="-1">${ruler()}</div></div>
</div>
<p class="goes">${t('goes')} ${t('past')}</p>
</section>
<form class="rig" autocomplete="off">
<fieldset><legend>${rig.which}</legend>
<button class="field" type="button" aria-haspopup="dialog"><img src="${car(ride.look, '640')}" width="92" height="40" alt=""><span><small>${copy.picker.field}</small><b data-chosen>${ride.make} ${ride.name}</b></span>${icon('caret-down-bold')}</button>
<div class="garage">${rides
    .map(
      (v, i) =>
        `<label><input type="radio" name="ride" value="${i}"${i ? '' : ' checked'}><img src="${car(v.look, 'thumb')}" width="176" height="96" alt="" loading="lazy" decoding="async"><span><span class="sr">${v.make} </span>${v.name}</span></label>`,
    )
    .join('')}</div></fieldset>
${choice('year', rig.year, years, year)}
${choice('engine', rig.engine, list.engines(ride.id, year), ride.engine)}
<fieldset><legend>${rig.paint}</legend>
<div class="paints">${(Object.entries(PAINTS) as [Paint, string][])
    .map(
      ([name, hex]) =>
        `<label title="${rig.paints[name]}"><input type="radio" name="paint" value="${hex}"${hex === ride.paint ? ' checked' : ''}><span style="background:${hex}"></span><span class="sr">${rig.paints[name]}</span></label>`,
    )
    .join(
      '',
    )}<label class="any" title="${rig.any}"><input type="color" name="any" value="#2fb6a8" aria-label="${rig.any}"><span></span></label></div></fieldset>
<fieldset class="supply"><legend data-supply>${rig.pump}</legend>
<div class="switch">${(['budi', 'market', 'home', 'ac', 'dc'] as const)
    .map(
      (s) =>
        `<label${suppliesFor(ride).includes(s) ? '' : ' hidden'}><input type="radio" name="supply" value="${s}"${s === supply ? ' checked' : ''}><span>${rig.supplies[s]}</span></label>`,
    )
    .join('')}</div></fieldset>
</form>
</main>
</div>

<section class="wrap printed">
<div class="words"><h2>${r.heading}</h2><p>${r.body}</p></div>
<div class="printer" data-face="${ride.face}"><div class="slot"></div><div class="mouth"><div class="feed">
<div class="paper">
<div class="masthead">${logo()}${plate(`<span class="letters"><span data-plate>${ride.plate}</span></span>`)}</div>
<p>${t('r-name', 'b')}<br>${t('r-driven')}</p>
<dl>
${line(t('r-fuel'), t('r-fuel-sen'), t('r-at'))}
${line(t('r-past'), t('r-past-sen'), t('r-past-at'), ` data-past${month.past ? '' : ' hidden'}`)}
${line(t('r-care'), t('r-care-sen'), r.careDetail)}
${line(r.tax, t('r-tax-sen'), t('r-tax-year'))}
</dl>
<dl class="ruled">${line(r.insurance, empty)}${line(r.toll, empty)}${line(r.wash, empty)}</dl>
<dl class="ruled">${line(r.total, t('r-total'), '', ' class="total"')}${line(r.each, t('r-each'))}</dl>
<p>${r.estimate}</p>
${barcode(ride.plate)}
</div></div></div></div>
</section>

<section class="wrap logs" aria-labelledby="logs">
<h2 id="logs">${copy.logs.heading}</h2><p>${copy.logs.body}</p>
<ul>${TILES.map(([id, name]) => `<li class="${id}">${icon(name)}<span>${copy.logs.tiles[id]}</span></li>`).join('')}</ul>
</section>

<section class="shots" aria-labelledby="shots">
<div class="wrap"><h2 id="shots">${copy.shots.heading}</h2><p>${copy.shots.body}</p></div>
<ul tabindex="0" aria-labelledby="shots">${copy.shots.list
    .map(
      ([id, title, detail]) =>
        `<li><h3>${title}</h3><p>${detail}</p><img src="${assets.url(`shots/${language}-${id}.webp`)}" width="603" height="1311" alt="" loading="lazy" decoding="async"></li>`,
    )
    .join('')}</ul>
</section>

<section class="wrap pump" aria-labelledby="pump">
<div class="words"><h2 id="pump">${copy.pump.heading}</h2>${t('p-from', 'p')}</div>
<ul>
<li><span class="grade g95">95</span><h3>${copy.pump.budi95}</h3>${t('p-95', 'b')}${t('p-95-market', 'p')}</li>
<li><span class="grade g97">97</span><h3>${copy.pump.ron97}</h3>${t('p-97', 'b')}<p>${copy.pump.noBudi}</p></li>
<li><span class="grade gd">D</span><h3>${copy.pump.diesel}</h3>${t('p-d', 'b')}${t('p-d-market', 'p')}</li>
</ul>
<p class="source">${linked(copy.pump.source, DATA_GOV)}</p>
</section>

<section class="wrap answers" aria-labelledby="answers">
<h2 id="answers">${copy.answers.heading}</h2>
<div>${copy.answers.list
    .map(
      ([question, answer]) =>
        `<details name="answers"><summary>${question}${icon('plus-bold')}</summary><p>${linked(answer, reference.links.budi)}</p></details>`,
    )
    .join('')}</div>
</section>

<section class="wrap contact" aria-labelledby="contact">
<div><h2 id="contact">${copy.contact.heading}</h2><p>${copy.contact.body}</p></div>
<a class="discord" href="${DISCORD_INVITE}" rel="noopener">${DISCORD}${copy.contact.discord}</a>
<p class="source">${linked(copy.contact.email, HELP)}</p>
</section>

<section class="wrap"><div class="end" data-face="kuning">
<img class="app" src="${assets.icon}" width="88" height="88" alt="" loading="lazy">
<h2>${copy.end.heading}</h2>${stores(copy.storeLines, copy.storeBadge)}<a class="button" href="#main">${copy.end.top}</a>
<div class="face">${dial(1, [])}<img src="${car(ride.look, '640')}" style="--w:${ride.width}" width="1000" height="${vehicleHeight(ride)}" alt="" loading="lazy" decoding="async"></div>
</div></section>

<dialog class="picker" aria-labelledby="picker">
<header><h2 id="picker">${copy.picker.title}</h2><button type="button" class="close" aria-label="${copy.picker.close}">${icon('x-bold')}</button></header>
<div class="tools">
<div class="switch">${(['car', 'motorcycle'] as const).map((kind) => `<label><input type="radio" name="kind" value="${kind}"${kind === 'car' ? ' checked' : ''}><span>${copy.picker[kind]}</span></label>`).join('')}</div>
<label class="search">${icon('magnifying-glass-bold')}<span class="sr">${copy.picker.search}</span><input type="search" placeholder="${copy.picker.placeholder}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="search"></label>
</div>
<div class="makes" role="group" aria-label="${copy.picker.field}"></div>
<ul class="models"></ul>
<p class="none" role="status"></p><p class="count sr" role="status"></p>
</dialog>

<footer class="wrap">
<p>${copy.foot.independent}</p>
<p>${copy.foot.sources}</p>
<nav aria-label="Kete"><a href="/privacy">${copy.foot.privacy}</a><a href="/terms">${copy.foot.terms}</a><a href="${HELP}">${copy.foot.help}</a><a href="${DISCORD_INVITE}" rel="noopener">Discord</a>${others.map((l) => `<a href="/${l}/" hreflang="${NAMES[l].tag}" lang="${NAMES[l].tag}">${NAMES[l].full}</a>`).join('')}</nav>
</footer>
<script type="application/json" id="data">${json({
    quick: packed,
    stills: Object.fromEntries(
      rides.map(({ look }) => [look, [car(look, '640'), car(look, '1000')]]),
    ),
    jobs,
    rates: builtRates,
    spoken,
    legends: { pump: rig.pump, plug: rig.plug },
    picker: {
      all: copy.picker.all,
      none: copy.picker.none,
      count: copy.picker.count,
      failed: copy.picker.failed,
    },
    list: assets.list,
  })}</script>
<script type="module" src="${assets.script}"></script>
</body>
</html>`
}

/** In the colours the app gives each of them. */
const TILES: [id: keyof Copy['logs']['tiles'], icon: string][] = [
  ['fuel', 'gas-pump-fill'],
  ['charge', 'charging-station-fill'],
  ['care', 'wrench-fill'],
  ['cover', 'shield-check-fill'],
  ['toll', 'letter-circle-p-fill'],
  ['wash', 'drop-fill'],
  ['papers', 'file-text-fill'],
  ['work', 'briefcase-fill'],
]

/** Sixty steps of fifty kilometres, a long one at every five hundred. */
function ruler(): string {
  const count = (KM.max - KM.min) / KM.step
  let short = ''
  let long = ''
  let labels = ''
  for (let i = 0; i <= count; i += 1) {
    const km = KM.min + i * KM.step
    const x = i * 10 + 30
    if (km % 500 === 0) {
      long += `M${x} 2V32`
      labels += `<text x="${x}" y="50">${formatKm(km)}</text>`
    } else short += `M${x} 6V24`
  }
  const width = count * 10 + 60
  return `<svg width="${width}" height="56" viewBox="0 0 ${width} 56" aria-hidden="true"><path class="short" d="${short}"/><path class="long" d="${long}"/>${labels}</svg>`
}

/** For an address that is not there, in every language at once. */
export const lost = (assets: Assets): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kete: not here</title><meta name="robots" content="noindex">${favicons}<style>${assets.css}</style></head>
<body><div class="hero lost" data-face="kuning"><header class="top"><a href="/">${titleBanner(...assets.title)}</a></header><main>
<h1>There is no page here.</h1><p class="lede"><a href="/en/">Kete in English</a></p>
<p class="lede" lang="ms">Tiada halaman di sini. <a href="/ms/">Kete dalam Bahasa Malaysia</a></p>
<p class="lede" lang="zh-Hans">找不到这一页。<a href="/zh/">Kete 简体中文</a></p>${dial(0, [])}</main></div></body></html>`
