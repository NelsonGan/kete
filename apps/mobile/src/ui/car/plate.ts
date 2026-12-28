import type { Geometry } from './format.ts'
import { letters } from './letters.generated.ts'

/** What is on a number plate, as it is written on the vehicle. */
export type Plate = { text: string; ev?: boolean }
type Colour = readonly [number, number, number]

const BLACK: Colour = [0.045, 0.048, 0.055]
const WHITE: Colour = [1, 1, 1]
const EDGE: Colour = [0.3, 0.31, 0.33]
const LIME: Colour = [0.553, 0.749, 0.133]
const HEIGHT = 110
const LONGEST = 520

/**
 * The plate on both ends of a car, as triangles: x, y, z in millimetres and a colour.
 * An ordinary one is black with white letters 70 mm tall. An electric one is white
 * with a lime strip.
 */
export function plateMesh(
  plate: Plate,
  places: Geometry['plates'],
  /** A motorcycle's is smaller. */
  scale = 1,
): Float32Array {
  const text = plate.text
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .trim()
  if (!text || !places.length) return new Float32Array()
  const font = letters[plate.ev ? 'electric' : 'road']
  const glyphs = [...text].map((c): [number, number[]] => font[c] ?? [0, []])
  const strip = plate.ev ? 48 : 0
  const natural = glyphs.reduce((sum, [advance]) => sum + advance / 10, 0)
  const squeeze = Math.min(1, (LONGEST - 50 - strip) / natural)
  const width = Math.max(plate.ev ? 430 : 300, natural * squeeze + 50 + strip)
  const out: number[] = []
  places.forEach((place, end) => {
    // A motorcycle has one at the back only.
    if (!place.y) return
    const way = end ? -1 : 1
    /** Across from the reader's left, up from the middle, and out from the car. */
    const point = (across: number, up: number, off: number, colour: Colour) =>
      out.push(
        place.x + way * off + (place.lean * up * scale) / HEIGHT,
        place.y + up * scale,
        -way * across * scale,
        ...colour,
      )
    const box = (x0: number, y0: number, x1: number, y1: number, off: number, colour: Colour) => {
      for (const [x, y] of [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y0],
        [x1, y1],
        [x0, y1],
      ] as const)
        point(x, y, off, colour)
    }
    const [w, h] = [width / 2, HEIGHT / 2]
    box(-w, -h, w, h, 0, plate.ev ? BLACK : EDGE)
    box(-w + 3, -h + 3, w - 3, h - 3, 2, plate.ev ? WHITE : BLACK)
    if (strip) box(-w + 3, -h + 3, -w + strip, h - 3, 4, LIME)
    let at = strip / 2 - (natural * squeeze) / 2
    for (const [advance, shape] of glyphs) {
      for (let i = 0; i < shape.length; i += 2)
        point(
          at + ((shape[i] as number) / 10) * squeeze,
          (shape[i + 1] as number) / 10 - 35,
          4,
          plate.ev ? BLACK : WHITE,
        )
      at += (advance / 10) * squeeze
    }
  })
  return new Float32Array(out)
}
