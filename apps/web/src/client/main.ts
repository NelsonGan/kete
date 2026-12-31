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
import type { Car, Model } from './car.ts'
import { drawingChanges } from './drawn.ts'
import { fetchList, type List, openPicker, type Words } from './picker.ts'
import { type Drawn, keep, keepShown, recall, recallShown, type SavedCar } from './saved.ts'

/** On its own, so that a blocker that takes it away leaves the rest working. */
const visit = import('./visit.ts').catch(() => null)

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
const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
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

const rig = one<HTMLFormElement>('.rig')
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
function wear(text: string) {
  if (text !== state.plate) {
    clearTimeout(worn)
    worn = window.setTimeout(photograph, 500)
  }
  state.plate = text
  for (const el of all('[data-plate]')) el.textContent = text || ' '
  if (shown?.look === ride.look) shown.car.wear(text, ride.grade === null)
}
plate.addEventListener('input', () => {
  // Tidied as it is typed, except while somebody is mending the middle of it.
  if (plate.selectionStart === plate.value.length) plate.value = formatPlate(plate.value)
  wear(plate.value.toUpperCase())
  own = true
  keep({ plate: formatPlate(plate.value) || undefined })
  if (shown?.look === ride.look) shown.car.present()
  else due = true
  show()
})
plate.addEventListener('blur', () => {
  const typed = formatPlate(plate.value)
  // Left empty, it goes back to the made-up one, and the next vehicle brings its own.
  if (!typed) own = false
  plate.value = typed || ride.plate
  wear(plate.value)
  show()
})
plate.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') plate.blur()
})
/** Whether the plate is the visitor's, and so stays on when they try another vehicle. */
let own = false
/** Typed while there was no vehicle to turn, so the next one turns to show it. */
let due = false

// The vehicle itself, still until there is a reason to turn it.
const stage = one<HTMLElement>('.stage')
const picture = one<HTMLImageElement>('.stage img')
const canvas = one<HTMLCanvasElement>('.stage canvas')
let shown: { look: string; aspect: number; car: Car } | null = null
let worn = 0
/** Done when the last vehicle to be picked is on the dial. */
let parked: Promise<void> = Promise.resolve()
/** The picture kept of the car, for the next visit to begin with. */
let drawnLast: Drawn | undefined
/** All that can be seen of it: another engine in the same body is the same picture. */
const chosenNow = () => [ride.look, ride.grade === null, paint, state.plate].join()
const kept3d = () => (drawnLast?.of === chosenNow() ? drawnLast : undefined)
/** A car the browser kept, whose figures are from a list there has been another of since. */
let old: { from: Listed; list: string } | null = null

/** Keeps what the car on the page needs to be there at once on the next visit. */
function remember() {
  if (returning || recall().car?.id !== ride.id) return
  keepShown({
    list: old?.from === source ? old.list : list,
    packed: source.only(ride.id),
    drawn: kept3d(),
  })
}

/** Takes a picture of the drawing, for the rest of the page and for the next visit. */
function photograph() {
  if (!shown || shown.look !== ride.look || canvas.hidden) return
  const src = shown.car.picture()
  pictures(src, false)
  drawnLast = { of: chosenNow(), aspect: shown.aspect, src }
  remember()
}

function wake(): Promise<Car | null> {
  car ??= import('./car.ts')
    .then((m) => m.open(canvas, stage, still.matches))
    .catch(() => {
      car = null
      return null
    })
  return car
}

const change = drawingChanges<Model>()

/** All that goes with the vehicle: called in the very frame that puts it there. */
function frame(aspect: number) {
  stage.style.setProperty('--w', String(ride.width))
  stage.style.setProperty('--a', String(aspect))
  one('[data-chosen]').textContent = `${ride.make} ${ride.name}`
  for (const el of all<HTMLElement>('.hero,.printer')) el.dataset.face = ride.face
  if (!own) plate.value = ride.plate
  wear(own ? state.plate : ride.plate)
  turns(Boolean(shown))
}

/**
 * Puts the vehicle on the dial in 3D, or its still. What was there stays until then.
 * `calm` is for one nobody has reached for yet: its own still will do, if it has one,
 * and for somebody saving data so will its shape.
 */
async function park(greet = false, calm = false) {
  const { id, look, engine, drawing } = ride
  const { current, load } = change(look, [id, look, engine, paint].join())
  // An electric one's plate has its own letters, which have to be here before it is.
  const letters =
    ride.grade === null ? document.fonts.load('1em PlateEv').catch(() => {}) : undefined
  const plain =
    calm &&
    (saving || Boolean(ride.still && paint === ride.paint) || Boolean(still.matches && kept3d()))
  const drawn = plain ? null : await wake()
  if (!current()) return
  if (drawn && shown?.look === look) {
    frame(shown.aspect)
    drawn.face(paint, !still.matches)
    setTimeout(() => current() && photograph(), 400)
    return
  }
  if (drawn) {
    try {
      const [model] = await Promise.all([load(() => drawn.load(look, drawing)), letters])
      // A press on the stage asks twice, and the first to get here has put it there.
      if (!current() || shown?.look === look) return
      drawn.install(model)
      shown = { look, aspect: model.length / model.height, car: drawn }
      frame(shown.aspect)
      if (due) drawn.present()
      due = false
      drawn.face(paint, false)
      canvas.hidden = false
      picture.style.visibility = 'hidden'
      photograph()
      if (greet && !still.matches) drawn.nod()
      return
    } catch {
      if (!current()) return
      // It loaded and then could not be drawn, so it is not the one to leave there.
      if (shown?.look === look) {
        shown.car.clear()
        shown = null
      }
    }
  }
  if (await redress(current)) return
  await letters
  await dress(current, plain)
}

/** Puts the kept picture of this very car there, if there is one and it can be shown. */
async function redress(current: () => boolean): Promise<boolean> {
  const known = kept3d()
  if (!known || !canvas.hidden) return false
  const next = new Image()
  next.src = known.src
  const sound = await next.decode().then(
    () => true,
    () => false,
  )
  if (!current()) return true
  if (!sound) {
    drawnLast = undefined
    remember()
    return false
  }
  if (!canvas.hidden) return true
  picture.style.visibility = ''
  pictures(known.src, false)
  frame(known.aspect)
  turns(true)
  return true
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
function pictures(src: string, plain: boolean) {
  picture.removeAttribute('srcset')
  for (const img of [picture, ...echoes]) {
    if (img.src !== src) img.src = src
    img.style.visibility = img === picture ? picture.style.visibility : ''
    img.height = vehicleHeight(ride)
    img.classList.toggle('shape', plain)
    img.style.setProperty('--w', String(ride.width))
    img.style.setProperty('--a', String(ride.aspect))
  }
}

/**
 * For a failed or missing drawing, or one that is yet `to come` when it is reached for.
 * Decodes the still before hiding the canvas.
 */
async function dress(current: () => boolean, toCome = false) {
  const own = paint === ride.paint ? ride.still : undefined
  if (!own && !every) every = await fetchList(list).catch(() => null)
  if (!current()) return
  const shape = every?.shapes[ride.drawing]
  const src = (own ?? shape?.paints[nearest(paint, shape.paints)] ?? ride.still)?.[1] ?? ''
  const next = new Image()
  next.src = src
  // With no picture to be had the space is empty: the old car would be the wrong one.
  await next.decode().catch(() => {})
  // The drawing may have been reached for, and have come, while this was on its way.
  if (!current() || shown?.look === ride.look) return
  shown?.car.clear()
  shown = null
  pictures(src, !own && Boolean(shape))
  frame(ride.aspect)
  if (toCome) turns(true)
  canvas.hidden = true
  picture.style.visibility = ''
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
  // From the start, unless the one that is on would be out of sight.
  strip.scrollLeft = 0
  const at = strip.querySelector(':checked')?.parentElement?.getBoundingClientRect()
  const past = at ? at.right - strip.getBoundingClientRect().right : 0
  if (past > 0) strip.scrollLeft = past + strip.clientWidth / 2
}

/** Another model, a few years old, in the paint most of them wear, or as it was `kept`. */
function pick(id: string, from: Listed, kept?: SavedCar, calm = Boolean(kept)) {
  source = from
  const years = from.years(id, thisYear)
  const year = kept && years.includes(kept.year) ? kept.year : (usualYear(years) ?? thisYear)
  Object.assign(choice, { id, year, engine: kept?.engine ?? null })
  const next = chosen()
  paint = kept?.paint ?? next.paint
  chips('year', years, choice.year)
  if (!own) state.plate = next.plate
  for (const [i, input] of all<HTMLInputElement>('[name=ride]').entries())
    input.checked = quick.models[i]?.[0] === id
  for (const input of all<HTMLInputElement>('[name=paint]')) input.checked = input.value === paint
  if (kept) one<HTMLInputElement>('[name=any]').value = paint
  fit(true, calm)
}

/** Puts what is chosen on the dial. Paint and plate stay, whatever the year and engine. */
function fit(another: boolean, calm = false) {
  const before = ride
  ride = chosen()
  const engines = source.engines(choice.id, choice.year)
  // The same ones stay as they are, or picking a roof would take the focus off it.
  const offered = all<HTMLInputElement>('[data-choice=engine] input').map((input) => input.value)
  if (another || engines.join() !== offered.join()) chips('engine', engines, ride.engine)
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
  rig.style.setProperty('--missing', String(rig.querySelectorAll('fieldset[hidden]').length))
  one('[data-supply]').textContent = ride.grade ? legends.pump : legends.plug
  show()
  if (!another && before.look === ride.look && before.grade === ride.grade) return
  parked = park(false, calm)
}

/** The car this browser kept is not on the dial yet: the list it is in is on its way. */
let returning = false
/** Until then the space is empty, because the first car would be the wrong one. */
function awaitCar(on: boolean) {
  returning = on
  if (!canvas.hidden) return
  for (const img of [picture, ...echoes]) img.style.visibility = on ? 'hidden' : ''
}
let tried = false
/** What the visitor chose, for the next time. It also outranks a kept one still to come. */
function keepCar() {
  // That one was tried, once each time the page is opened. Never which.
  if (!tried) void visit.then((v) => v?.count('Vehicle Tried'))
  tried = true
  if (returning) {
    returning = false
    // Nothing else would fill the space after a year of the same shape.
    void park()
    letGo()
  }
  keep({ car: { id: choice.id, year: choice.year, engine: choice.engine, paint } })
  remember()
}

rig.addEventListener('input', (e) => {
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
    void park()
  }
  if (input.name !== 'supply' && input !== range && input !== plate) keepCar()
})

/** The whole catalogue, once somebody has asked for it. */
let every: List | null = null
one('.field').addEventListener('click', () => {
  openPicker(list, picker, ride, (id, opened) => {
    every = opened
    pick(id, opened)
    keepCar()
  })
})

// The drawing is about 240 KB, so it waits for the page, and for anybody saving data
// or motion it waits until they reach for it.
stage.addEventListener('focus', () => {
  if (!shown && !returning) void park()
})
// The first drag can begin before there is anything to turn, so it is kept and applied.
stage.addEventListener('pointerdown', (down) => {
  if (shown || returning) return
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
  void park().then(() => {
    if (!shown) return
    ready = shown.car
    if (moved) ready?.slide(moved)
    moved = 0
  })
})
const greets = !still.matches && !saving
if (greets) {
  const later = () =>
    setTimeout(() => {
      if (!car && !returning) void park(true)
    }, 1200)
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
rig.reset()
range.value = String(KM.start)
plate.value = ride.plate
const kept = recall()
if (kept.plate) {
  own = true
  plate.value = kept.plate
  wear(kept.plate)
  show()
}
const has = (from: Listed, id: string) => from.catalogue.models.some((m) => m.id === id)
/** Whether somebody went to the stage while there was nothing on it to turn. */
const reached = () => document.activeElement === stage
/** Shows the page, once what is on it is the visitor's. */
function letGo() {
  // Settled while nothing may move, or the needle would swing over from the first car.
  document.body.getBoundingClientRect()
  document.documentElement.classList.remove('held')
}
/** The space has the picture from the last visit, or is empty until `park` has one. */
function bringBack(mine: SavedCar, from: Listed, last?: Drawn) {
  awaitCar(true)
  returning = false
  drawnLast = last
  pick(mine.id, from, mine)
  const known = kept3d()
  frame(known?.aspect ?? ride.aspect)
  if (known) {
    picture.style.visibility = ''
    pictures(known.src, false)
    turns(true)
  }
  if (reached()) void park()
  if (known) letGo()
  // Its picture is on its way, and the page comes with it unless that takes too long.
  else void Promise.race([parked, new Promise((late) => setTimeout(late, 600))]).then(letGo)
}
/** The figures of a kept car, when there is a newer list than the one they came from. */
function renew(mine: SavedCar, was: Listed) {
  fetchList(list)
    .then((from) => {
      every = from
      if (source !== was || !has(from, mine.id)) return
      const { id, year, engine } = choice
      if (JSON.stringify(from.only(id)) !== JSON.stringify(was.only(id)))
        pick(id, from, { id, year, engine, paint })
      else source = from
      remember()
    })
    .catch(() => {})
}
/** The car the page came with, its years worked out again in a year it was not built for. */
function stay() {
  if (source.years(choice.id, thisYear)[0] !== builtYear) pick(choice.id, near, undefined, true)
}
const { car: mine } = kept
const last = mine && recallShown(mine)
if (!mine) {
  stay()
  letGo()
} else if (has(near, mine.id)) bringBack(mine, near, last?.drawn)
else if (last) {
  if (last.list !== list) old = last
  bringBack(mine, last.from, last.drawn)
  if (old) renew(mine, last.from)
} else {
  awaitCar(true)
  fetchList(list)
    .catch(() => null)
    .then((from) => {
      if (!returning) return
      if (from) every = from
      if (from && has(from, mine.id)) {
        bringBack(mine, from)
        return remember()
      }
      // No list, or no such model in it now.
      awaitCar(false)
      stay()
      letGo()
      if (greets || reached()) void park(greets)
    })
}
