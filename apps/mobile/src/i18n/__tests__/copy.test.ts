import { en } from '../en'
import { ms } from '../ms'
import { zh } from '../zh'

type Tree = { [key: string]: string | Tree }
const flat = (tree: Tree, path = ''): [string, string][] =>
  Object.entries(tree).flatMap(([key, value]): [string, string][] =>
    typeof value === 'string' ? [[path + key, value]] : flat(value, `${path}${key}.`),
  )
const english = flat(en)
const others = { ms: new Map(flat(ms)), zh: new Map(flat(zh)) }
const everything = [...english, ...others.ms, ...others.zh]
const holes = (text: string) => (text.match(/\{\{\w+\}\}/g) ?? []).sort()
const marks = (text: string) => (text.match(/<\/?[bi]>/g) ?? []).sort()

test.each(Object.entries(others))(
  '%s fills in the same gaps and marks the same things',
  (_, words) => {
    const wrong = english.filter(([key, text]) => {
      const other = words.get(key)
      if (!other) return true
      // English says "one vehicle" in words where the others count it, and either is right.
      const same = /_(one|other)$/.test(key) || String(holes(text)) === String(holes(other))
      return !same || String(marks(text)) !== String(marks(other))
    })
    expect(wrong.map(([key]) => key)).toEqual([])
  },
)

test('no copy has a dash standing in for a comma, or a trailing space', () => {
  expect(everything.filter(([, text]) => /\u2014|^\s|\s$/.test(text))).toEqual([])
})

test('never claims to be the government', () => {
  const claims = everything.filter(([, text]) =>
    /\bofficial app\b|aplikasi rasmi kerajaan|官方应用/i.test(text),
  )
  expect(claims).toEqual([])
})

test('sync uses the same plain words as the retry and discard buttons', () => {
  expect(ms.sync.loseEdit).toContain('dari telefon ini')
  expect(ms.sync.refused).toContain('dihantar')
  expect(zh.sync.refused).toContain(zh.retry)
  expect(zh.sync.refused).toContain(zh.sync.discard)
  expect(zh.sync.archiveCar).toContain('把')
})
