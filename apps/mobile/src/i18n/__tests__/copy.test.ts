import { en } from '../en'
import { ms } from '../ms'

type Tree = { [key: string]: string | Tree }
const flat = (tree: Tree, path = ''): [string, string][] =>
  Object.entries(tree).flatMap(([key, value]): [string, string][] =>
    typeof value === 'string' ? [[path + key, value]] : flat(value, `${path}${key}.`),
  )
const english = flat(en)
const malay = new Map(flat(ms))
const holes = (text: string) => (text.match(/\{\{\w+\}\}/g) ?? []).sort()
const marks = (text: string) => (text.match(/<\/?[bi]>/g) ?? []).sort()

test('both languages fill in the same gaps and mark the same things', () => {
  const wrong = english.filter(([key, text]) => {
    const other = malay.get(key)
    if (!other) return true
    // English says "one vehicle" in words where Malay counts it, and either is right.
    const same = /_(one|other)$/.test(key) || String(holes(text)) === String(holes(other))
    return !same || String(marks(text)) !== String(marks(other))
  })
  expect(wrong.map(([key]) => key)).toEqual([])
})

test('no copy has a dash standing in for a comma, or a trailing space', () => {
  const wrong = [...english, ...malay].filter(([, text]) => /\u2014|^\s|\s$/.test(text))
  expect(wrong).toEqual([])
})

test('never claims to be the government', () => {
  const claims = [...english, ...malay].filter(([, text]) =>
    /\bofficial app\b|aplikasi rasmi kerajaan/i.test(text),
  )
  expect(claims).toEqual([])
})
