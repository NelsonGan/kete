import { type CatalogueModel, drawnLook, searchModels, type VehicleKind } from '@kete/shared'
import { type Listed, type ListFile, NEWEST, unpack } from '../list.ts'
import type { Ride } from '../model.ts'
import { drawnCars } from './drawn.ts'

/** The app's "Which one is it?" sheet: a brand, then a model, or any part of a name. */
export interface Words {
  all: string
  none: string
  count: string
  failed: string
}
export type List = Listed & Pick<ListFile, 'shapes'>

const one = <T extends Element>(selector: string) =>
  document.querySelector(`.picker ${selector}`) as T

let list: Promise<List> | null = null
export const fetchList = (url: string): Promise<List> => {
  list ??= fetch(url)
    .then((reply) => {
      if (!reply.ok) throw new Error(`${reply.status}`)
      return reply.json() as Promise<ListFile>
    })
    .then((packed) => ({ ...unpack(packed), shapes: packed.shapes }))
  // Tried again the next time it is opened.
  list.catch(() => {
    list = null
  })
  return list
}

type Chosen = (id: string, list: List) => void
let make: string | null = null
let chosen: Chosen = () => {}
let words: Words
let opened: List | null = null
/** Empty until it is here, and when it cannot be had: every row shows its shape. */
let drawn: Record<string, string> = {}

const dialog = document.querySelector('.picker') as HTMLDialogElement
const search = one<HTMLInputElement>('input[type=search]')
const makes = one<HTMLElement>('.makes')
const models = one<HTMLUListElement>('.models')
const none = one<HTMLElement>('.none')
const count = one<HTMLElement>('.count')
const kind = () => one<HTMLInputElement>('[name=kind]:checked').value as VehicleKind

function button(text: string, press: () => void): HTMLButtonElement {
  const it = document.createElement('button')
  it.type = 'button'
  it.textContent = text
  it.addEventListener('click', press)
  return it
}

function showMakes(all: List) {
  const row = (id: string | null, name: string) => {
    const it = button(name, () => {
      make = make === id ? null : id
      for (const other of makes.children as Iterable<HTMLElement> & HTMLCollection) {
        const on = other.dataset.id === (make ?? '')
        other.setAttribute('aria-pressed', String(on))
        other.tabIndex = on ? 0 : -1
      }
      showModels(all)
    })
    it.dataset.id = id ?? ''
    it.setAttribute('aria-pressed', String(id === make))
    // One stop for Tab. The arrows go through the rest.
    it.tabIndex = id === make ? 0 : -1
    return it
  }
  makes.replaceChildren(
    row(null, words.all),
    ...all.catalogue.makes.filter((m) => m.kind.includes(kind())).map((m) => row(m.id, m.name)),
  )
  makes.scrollTo(0, 0)
}

function showModels(all: List) {
  const within = make
    ? { ...all.catalogue, models: all.catalogue.models.filter((m) => m.make === make) }
    : all.catalogue
  // A word with no Latin letter or digit in it is nobody's name here, and is not "everything".
  const typed = search.value.trim()
  const nameless = typed && !/[a-z0-9]/i.test(typed.normalize('NFD'))
  const found = nameless ? [] : searchModels(within, typed, kind(), make ? 200 : 40)
  models.replaceChildren(...found.map((model) => row(model, all)))
  models.scrollTo(0, 0)
  none.textContent = found.length ? '' : words.none
  count.textContent = found.length ? words.count.replace('{count}', String(found.length)) : ''
}

function row(model: CatalogueModel, all: List): HTMLLIElement {
  const ride = all.ride(model.id, NEWEST)
  const it = button('', () => {
    dialog.close()
    chosen(model.id, all)
  })
  const picture = new Image(82, 40)
  picture.alt = ''
  picture.loading = 'lazy'
  const shape = all.shapes[ride.drawing].paints[ride.paint]?.[0] ?? ''
  // Its own model or none: a shape is in the right paint, and another make's car is not.
  const look = drawnLook(ride.look, drawn)
  picture.src = look ? `/cars/${look}-thumb.${drawn[look]}.webp` : shape
  picture.addEventListener(
    'error',
    () => {
      picture.src = shape
    },
    { once: true },
  )
  const name = document.createElement('b')
  name.textContent = model.name
  const maker = document.createElement('small')
  maker.textContent = ride.make
  const text = document.createElement('span')
  text.append(name, maker)
  it.append(picture, text)
  const li = document.createElement('li')
  li.append(it)
  return li
}

search.addEventListener('input', () => {
  if (opened) showModels(opened)
})
search.addEventListener('keydown', (e) => {
  // Enter and the arrows belong to the keyboard while it is still composing a word.
  // Safari says so with the key code alone.
  if (e.isComposing || e.keyCode === 229) return
  const first = models.querySelector('button')
  if (e.key !== 'Enter' && e.key !== 'ArrowDown') return
  e.preventDefault()
  if (e.key === 'Enter') first?.click()
  else first?.focus()
})
/** Up and down through a list, and back to the search from the top of the models. */
const walk = (list: HTMLElement, before?: HTMLElement) =>
  list.addEventListener('keydown', (e) => {
    const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
    if (!by) return
    const buttons = [...list.querySelectorAll('button')]
    const next = buttons.indexOf(document.activeElement as HTMLButtonElement) + by
    e.preventDefault()
    if (next < 0) before?.focus()
    else buttons[next]?.focus()
  })
walk(makes)
walk(models, search)
for (const input of document.querySelectorAll('.picker [name=kind]'))
  input.addEventListener('change', () => {
    make = null
    if (!opened) return
    showMakes(opened)
    showModels(opened)
  })
one('.close').addEventListener('click', () => dialog.close())
// A press on what is behind it closes it, as anywhere.
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) dialog.close()
})

export function openPicker(url: string, text: Words, now: Ride, then: Chosen) {
  words = text
  chosen = then
  make = null
  search.value = ''
  for (const input of document.querySelectorAll<HTMLInputElement>('.picker [name=kind]'))
    input.checked = input.value === now.kind
  none.textContent = ''
  count.textContent = ''
  dialog.showModal()
  // On a phone this would bring the keyboard up over the list.
  if (matchMedia('(hover: hover)').matches) search.focus()
  const cars = drawnCars().catch(() => ({}))
  Promise.all([fetchList(url), cars]).then(
    ([all, looks]) => {
      drawn = looks
      opened = all
      showMakes(all)
      showModels(all)
    },
    () => {
      none.textContent = words.failed
    },
  )
}
