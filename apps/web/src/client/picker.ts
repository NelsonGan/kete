import { type CatalogueModel, searchModels, type VehicleKind } from '@kete/shared'
import { type Listed, type Packed, unpack } from '../list.ts'
import type { Ride } from '../model.ts'

/** The app's "Which one is it?" sheet: a brand, then a model, or any part of a name. */
export interface Words {
  all: string
  none: string
  failed: string
}
export type List = Listed & Pick<Packed, 'shapes'>

const one = <T extends Element>(selector: string) =>
  document.querySelector(`.picker ${selector}`) as T

let list: Promise<List> | null = null
const fetchList = (url: string): Promise<List> => {
  list ??= fetch(url)
    .then((reply) => {
      if (!reply.ok) throw new Error(`${reply.status}`)
      return reply.json() as Promise<Packed>
    })
    .then((packed) => ({ ...unpack(packed, 'VJY 4827'), shapes: packed.shapes }))
  // Tried again the next time it is opened.
  list.catch(() => {
    list = null
  })
  return list
}

type Chosen = (ride: Ride, list: List) => void
let make: string | null = null
let chosen: Chosen = () => {}
let words: Words
let opened: List | null = null

const dialog = document.querySelector('.picker') as HTMLDialogElement
const search = one<HTMLInputElement>('input[type=search]')
const makes = one<HTMLElement>('.makes')
const models = one<HTMLUListElement>('.models')
const none = one<HTMLElement>('.none')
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
      for (const other of makes.children)
        other.setAttribute(
          'aria-pressed',
          String((other as HTMLElement).dataset.id === (make ?? '')),
        )
      showModels(all)
    })
    it.dataset.id = id ?? ''
    it.setAttribute('aria-pressed', String(id === make))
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
  const found = searchModels(within, search.value, kind(), make ? 200 : 40)
  models.replaceChildren(...found.map((model) => row(model, all)))
  models.scrollTo(0, 0)
  none.textContent = found.length ? '' : words.none
}

function row(model: CatalogueModel, all: List): HTMLLIElement {
  const ride = all.rideOf(model.id)
  const it = button('', () => {
    dialog.close()
    chosen(ride, all)
  })
  const picture = new Image(82, 40)
  picture.alt = ''
  picture.loading = 'lazy'
  picture.src = all.shapes[ride.drawing].paints[ride.paint]?.[0] ?? ''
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
  if (e.key !== 'Enter') return
  e.preventDefault()
  models.querySelector('button')?.click()
})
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
  dialog.showModal()
  // On a phone this would bring the keyboard up over the list.
  if (matchMedia('(hover: hover)').matches) search.focus()
  fetchList(url).then(
    (all) => {
      opened = all
      showMakes(all)
      showModels(all)
    },
    () => {
      none.textContent = words.failed
    },
  )
}
