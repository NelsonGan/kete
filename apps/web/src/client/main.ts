import type { CareJob } from '@kete/shared'
import { dateOf, formatKm, formatPlate, formatRm, monthOf, quotaLitres } from '@kete/shared'
import { dialTicks, needleTurn } from '../dial.ts'
import { type Listed, type Packed, type Picture, unpack, usualYear } from '../list.ts'
import {
  KM,
  monthOfDriving,
  needleAt,
  type Rates,
  type Ride,
  type Supply,
  scaleOf,
  suppliesFor,
  vehicleHeight,
} from '../model.ts'
import { fill, pumpWords, type Spoken, wordsFor } from '../text.ts'
import type { LiveRates } from '../worker.ts'
import type { Car } from './car.ts'
import { fetchList, type List, openPicker, type Words } from './picker.ts'

/** `still` is a picture of this very model. Without one its shape stands in. */
type Shown = Ride & { still?: Picture }
interface Data {
  quick: Packed
  stills: Record<string, Picture>
  jobs: CareJob[]
  rates: Rates
  spoken: Spoken
  legends: { pump: string; plug: string }
  picker: Words
  list: string
}

const one = <T extends Element>(selector: string) => document.querySelector(selector) as T
const all = <T extends Element>(selector: string) => [...document.querySelectorAll<T>(selector)]

const { quick, stills, jobs, rates, spoken, legends, picker, list } = JSON.parse(
  one('#data').textContent ?? '',
) as Data
/** The newest year the page was built with, which a new year's visitor is past. */
const builtYear = Number(one<HTMLInputElement>('[name=year]')?.value)
const still = matchMedia('(prefers-reduced-motion: reduce)')
document.documentElement.classList.add('js')

/** Where the vehicle on the dial came from: the few on the page, or the whole catalogue. */
let source = unpack(quick)
const near = source
const thisYear = Number(dateOf(Date.now()).slice(0, 4))
const choice = {
  id: quick.models[0]?.[0] ?? '',
  year: thisYear,
  engine: null as string | null,
}
choice.year = usualYear(source.years(choice.id, thisYear)) ?? thisYear
const chosen = (): Shown => {
  const it = source.ride(choice.id, choice.year, choice.engine)
  return { ...it, still: stills[it.look] }
}
let ride = chosen()
let paint = ride.paint
/** Kept apart from what is charged now, for a car that leaves no choice and the one after. */
const wishes: Record<'pump' | 'plug', Supply> = { pump: 'budi', plug: 'home' }
let car: Promise<Car | null> | null = null
const state = { km: KM.start as number, supply: 'budi' as Supply, plate: ride.plate }

const slots = new Map(all<HTMLElement>('[data-t]').map((el) => [el.dataset.t as string, el]))
const say = (words: Record<string, string>) => {
  for (const [id, text] of Object.entries(words)) {
    const el = slots.get(id)
    if (el && el.innerHTML !== text) el.innerHTML = text
  }
}

const range = one<HTMLInputElement>('#km')
const on = one<SVGPathElement>('.gauge .on')
const off = one<SVGPathElement>('.gauge .off')
const needle = one<SVGGElement>('.gauge .needle')

function show() {
  const month = monthOfDriving(ride, state, rates, jobs)
  say(wordsFor(ride, state, month, rates.quotaLitres, spoken))
  one<HTMLElement>('[data-past]').hidden = !month.past
  const value = needleAt(ride, month)
  const ticks = dialTicks(value)
  on.setAttribute('d', ticks.on)
  off.setAttribute('d', ticks.off)
  needle.style.transform = needleTurn(value)
  range.setAttribute(
    'aria-valuetext',
    fill(spoken.dial.spoken, { km: formatKm(state.km), amount: formatRm(month.energySen) }),
  )
}

// The ruler: a strip that scrolls, so a flick on a phone runs on as it does anywhere.
const track = one<HTMLElement>('.track')
const STEP = 10
const place = (km: number) => ((km - KM.min) / KM.step) * STEP
const gauge = one<HTMLElement>('.gauge')
let settle = 0
track.scrollLeft = place(state.km)
track.addEventListener(
  'scroll',
  () => {
    const steps = Math.round(track.scrollLeft / STEP)
    const km = Math.max(KM.min, Math.min(KM.max, KM.min + steps * KM.step))
    gauge.classList.add('sliding')
    clearTimeout(settle)
    settle = window.setTimeout(() => gauge.classList.remove('sliding'), 200)
    if (km === state.km) return
    state.km = km
    range.value = String(km)
    show()
  },
  { passive: true },
)
range.addEventListener('input', () => {
  state.km = Number(range.value)
  track.scrollLeft = place(state.km)
  show()
})
addEventListener('resize', () => {
  track.scrollLeft = place(state.km)
})
// A mouse has nothing to flick with, so it pulls the strip along.
track.addEventListener('pointerdown', (down) => {
  if (down.pointerType !== 'mouse') return
  const from = track.scrollLeft
  track.setPointerCapture(down.pointerId)
  const move = (e: PointerEvent) => {
    track.scrollLeft = from - (e.clientX - down.clientX)
  }
  track.addEventListener('pointermove', move)
  track.addEventListener(
    'lostpointercapture',
    () => track.removeEventListener('pointermove', move),
    {
      once: true,
    },
  )
})

// The plate.
const plate = one<HTMLInputElement>('#plate')
/** The same letters on the vehicle, white for an electric one as in the box. */
const bolt = () => void car?.then((drawn) => drawn?.wear(state.plate, ride.grade === null))
function wear(text: string) {
  state.plate = text
  bolt()
  for (const el of all('[data-plate]')) el.textContent = text || ' '
}
plate.addEventListener('input', () => {
  // Tidied as it is typed, except while somebody is mending the middle of it.
  if (plate.selectionStart === plate.value.length) plate.value = formatPlate(plate.value)
  wear(plate.value.toUpperCase())
  own = true
  void car?.then((drawn) => drawn?.present())
  show()
})
plate.addEventListener('blur', () => {
  plate.value = formatPlate(plate.value) || ride.plate
  wear(plate.value)
  show()
})
plate.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') plate.blur()
})
/** Whether the plate is the visitor's, and so stays on when they try another vehicle. */
let own = false

// The vehicle itself, still until there is a reason to turn it.
const stage = one<HTMLElement>('.stage')
const picture = one<HTMLImageElement>('.stage img')
const canvas = one<HTMLCanvasElement>('.stage canvas')
let shown = ''

function wake(): Promise<Car | null> {
  car ??= import('./car.ts')
    .then((m) => {
      const drawn = m.open(canvas, stage, still.matches)
      drawn.wear(state.plate, ride.grade === null)
      if (own) drawn.present()
      return drawn
    })
    .catch(() => {
      car = null
      return null
    })
  return car
}

/** What is on its way, so that two reasons to fetch one drawing fetch it once. */
let coming: { look: string; done: Promise<number | null> } | null = null

/** Puts the vehicle on the dial in 3D. Where that fails the picture stays. */
async function park(greet = false) {
  const wanted = ride.look
  const drawn = await wake()
  if (!drawn) return
  try {
    if (shown !== wanted) {
      if (coming?.look !== wanted) coming = { look: wanted, done: drawn.load(wanted, ride.drawing) }
      const { done } = coming
      const aspect = await done.finally(() => {
        if (coming?.done === done) coming = null
      })
      if (!aspect || ride.look !== wanted || shown === wanted) return
      shown = wanted
      stage.style.setProperty('--a', String(aspect))
      drawn.face(paint, false)
      turns(true)
      canvas.hidden = false
      picture.style.visibility = 'hidden'
      if (greet && !still.matches) drawn.nod()
      if (!ride.still || paint !== ride.paint) echo(drawn)
    } else {
      drawn.face(paint, !still.matches)
      setTimeout(() => shown === wanted && echo(drawn), 400)
    }
  } catch {
    // An older request can fail after a newer one has put the vehicle there.
    if (ride.look !== wanted || shown === wanted) return
    canvas.hidden = true
    picture.style.visibility = ''
    turns(false)
    void dress()
  }
}

/** Whether there is anything to turn, for the hand, the hint and a screen reader. */
function turns(can: boolean) {
  gauge.classList.toggle('flat', !can)
  stage.tabIndex = can ? 0 : -1
  stage.setAttribute('role', can ? 'slider' : 'presentation')
}

/**
 * The other pictures of it: in the field, which is all of the vehicle a phone shows
 * beside the years, and at the foot of the page.
 */
const echoes = [one<HTMLImageElement>('.field img'), one<HTMLImageElement>('.end .face img')]
/** Draws them from the one that turns. */
function echo(drawn: Car) {
  const src = drawn.picture()
  for (const img of echoes) {
    img.src = src
    img.classList.remove('shape')
  }
}

/** Puts the still picture in place: its own, or its shape in the nearest colour. */
async function dress() {
  const wanted = `${ride.look} ${paint}`
  // Its own picture is in its own paint. Any other colour needs the shapes, once.
  const own = paint === ride.paint ? ride.still : undefined
  if (!own && !every) every = await fetchList(list).catch(() => null)
  // Something else was chosen meanwhile, or the one that turns got here first.
  if (wanted !== `${ride.look} ${paint}` || shown === ride.look) return
  const shape = every?.shapes[ride.drawing]
  const [small, large] = own ??
    shape?.paints[nearest(paint, shape.paints)] ??
    ride.still ?? ['', '']
  const plain = !own && Boolean(shape)
  for (const img of [picture, ...echoes]) {
    img.removeAttribute('srcset')
    img.src = plain || img === picture ? large : small
    img.height = vehicleHeight(ride)
    img.classList.toggle('shape', plain)
    img.style.setProperty('--w', String(ride.width))
    img.style.setProperty('--a', String(ride.aspect))
  }
}

const rgb = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
/** The shapes come in ten paints, so any other colour borrows the nearest. */
function nearest(hex: string, paints: Record<string, unknown>): string {
  const want = rgb(hex)
  const away = (other: string) =>
    rgb(other).reduce((sum, c, i) => sum + (c - (want[i] ?? 0)) ** 2, 0)
  return Object.keys(paints).reduce((a, b) => (away(b) < away(a) ? b : a))
}

/** A row of chips for the years or the engines there are, out of the way when there is one. */
function chips(name: 'year' | 'engine', all: (string | number)[], on: string | number) {
  const row = one<HTMLElement>(`[data-choice=${name}]`)
  row.hidden = all.length < 2
  const strip = row.querySelector('.chips') as HTMLElement
  strip.replaceChildren(
    ...all.map((value) => {
      const input = document.createElement('input')
      input.type = 'radio'
      input.name = name
      input.value = String(value)
      input.checked = value === on
      const text = document.createElement('span')
      text.textContent = String(value)
      const label = document.createElement('label')
      label.append(input, text)
      return label
    }),
  )
  strip.scrollLeft = 0
}

/** Another model, a few years old, in the paint most of them wear. */
function pick(id: string, from: Listed) {
  source = from
  const years = from.years(id, thisYear)
  Object.assign(choice, { id, year: usualYear(years) ?? thisYear, engine: null })
  const next = chosen()
  paint = next.paint
  chips('year', years, choice.year)
  if (!own) {
    plate.value = next.plate
    wear(next.plate)
  }
  one('[data-chosen]').textContent = `${next.make} ${next.name}`
  for (const [i, input] of all<HTMLInputElement>('[name=ride]').entries())
    input.checked = quick.models[i]?.[0] === id
  for (const input of all<HTMLInputElement>('[name=paint]')) input.checked = input.value === paint
  fit(true)
}

/** Puts what is chosen on the dial. Paint and plate stay, whatever the year and engine. */
function fit(another: boolean) {
  const before = ride
  ride = chosen()
  bolt()
  const engines = source.engines(choice.id, choice.year)
  // The same ones stay as they are, or picking a roof would take the focus off it.
  const offered = all<HTMLInputElement>('[data-choice=engine] input').map((input) => input.value)
  if (another || engines.join() !== offered.join()) chips('engine', engines, ride.engine)
  for (const el of all<HTMLElement>('.hero,.printer')) el.dataset.face = ride.face
  for (const [i, el] of all('.gauge .dial text').entries())
    el.textContent = `RM${(scaleOf(ride.kind) * (i + 1)) / 300}`
  const supplies = suppliesFor(ride)
  const wish = ride.grade ? wishes.pump : wishes.plug
  state.supply = supplies.includes(wish) ? wish : (supplies[0] as Supply)
  for (const input of all<HTMLInputElement>('[name=supply]')) {
    ;(input.parentElement as HTMLElement).hidden = !supplies.includes(input.value as Supply)
    input.checked = input.value === state.supply
  }
  one<HTMLElement>('.supply').hidden = supplies.length < 2
  one('[data-supply]').textContent = ride.grade ? legends.pump : legends.plug
  show()
  if (!another && before.look === ride.look) return
  canvas.hidden = true
  shown = ''
  picture.style.visibility = ''
  void car?.then((drawn) => drawn?.clear())
  void dress()
  // A model with a picture of its own has a drawing to turn. The rest say so by turning.
  turns(Boolean(ride.still))
  stage.style.setProperty('--w', String(ride.width))
  stage.style.setProperty('--a', String(ride.aspect))
  void park()
}

one<HTMLFormElement>('.rig').addEventListener('input', (e) => {
  const input = e.target as HTMLInputElement
  if (input.name === 'ride') pick(quick.models[Number(input.value)]?.[0] as string, near)
  if (input.name === 'year') {
    choice.year = Number(input.value)
    fit(false)
  }
  if (input.name === 'engine') {
    choice.engine = input.value
    fit(false)
  }
  if (input.name === 'supply') {
    state.supply = input.value as Supply
    wishes[ride.grade ? 'pump' : 'plug'] = state.supply
    show()
  }
  if (input.name === 'paint' || input.name === 'any') {
    paint = input.value
    if (input.name === 'any')
      for (const other of all<HTMLInputElement>('[name=paint]')) other.checked = false
    if (!shown) void dress()
    void park()
  }
})

/** The whole catalogue, once somebody has asked for it. */
let every: List | null = null
one('.field').addEventListener('click', () => {
  openPicker(list, picker, ride, (id, opened) => {
    every = opened
    pick(id, opened)
  })
})

// The drawing is about 240 KB, so it waits for the page, and for anybody saving data
// or motion it waits until they reach for it.
stage.addEventListener('focus', () => {
  if (!shown) void park()
})
// The first drag can begin before there is anything to turn, so it is kept and applied.
stage.addEventListener('pointerdown', (down) => {
  if (shown) return
  let last = down.clientX
  let moved = 0
  let ready: Car | null = null
  const move = (e: PointerEvent) => {
    if (e.pointerId !== down.pointerId) return
    moved += e.clientX - last
    last = e.clientX
    if (!ready) return
    ready.slide(moved)
    moved = 0
  }
  const end = (e: PointerEvent) => {
    if (e.pointerId !== down.pointerId) return
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', end)
    removeEventListener('pointercancel', end)
  }
  addEventListener('pointermove', move)
  addEventListener('pointerup', end)
  addEventListener('pointercancel', end)
  void park().then(async () => {
    if (!shown) return
    ready = await wake()
    if (moved) ready?.slide(moved)
    moved = 0
  })
})
const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
if (!still.matches && !saving) {
  const later = () => setTimeout(() => void park(true), 1200)
  if (document.readyState === 'complete') later()
  else addEventListener('load', later, { once: true })
}

// The receipt prints once, when there is enough of it on screen to watch.
const printer = one<HTMLElement>('.printer')
new IntersectionObserver(
  (seen, watcher) => {
    if (!seen.some((s) => s.isIntersecting)) return
    printer.classList.add('out')
    watcher.disconnect()
  },
  { rootMargin: '0px 0px -30% 0px' },
).observe(printer)

// This week's prices. Without them the page keeps the ones it was built with, dated.
fetch('/prices.json')
  .then((reply) => (reply.ok ? (reply.json() as Promise<LiveRates>) : null))
  .then((live) => {
    if (!live) return
    const { week, quota, home, ac, dc } = live
    Object.assign(rates, {
      week,
      home,
      ac,
      dc,
      quotaLitres: quotaLitres(quota, monthOf(Date.now())),
    })
    say(pumpWords(week, spoken))
    show()
  })
  .catch(() => {})

// A browser that comes back here may have kept some of what was chosen and not the rest.
one<HTMLFormElement>('.rig').reset()
range.value = String(KM.start)
plate.value = ride.plate
if (source.years(choice.id, thisYear)[0] !== builtYear) pick(choice.id, near)
