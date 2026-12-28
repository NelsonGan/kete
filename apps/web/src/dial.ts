/** The dial from the app's `src/ui/Dial.tsx`, at one size: half a turn of sixty ticks. */
export const DIAL = { width: 360, height: 212, cx: 180, cy: 200, radius: 174, ticks: 60 } as const
const LONG = new Set([0, 20, 30, 40, 60])

const at = (radius: number, turn: number): string => {
  const angle = Math.PI * (1 + turn)
  return `${(DIAL.cx + radius * Math.cos(angle)).toFixed(1)} ${(DIAL.cy + radius * Math.sin(angle)).toFixed(1)}`
}

/** The ticks up to the needle, and the ones past it. */
export function dialTicks(value: number): { on: string; off: string } {
  let on = ''
  let off = ''
  const lit = Math.floor(value * DIAL.ticks + 0.001)
  for (let i = 0; i <= DIAL.ticks; i += 1) {
    const turn = i / DIAL.ticks
    const inner = DIAL.radius - DIAL.width * (LONG.has(i) ? 0.066 : 0.038)
    const tick = `M${at(DIAL.radius, turn)}L${at(inner, turn)}`
    if (i <= lit && value > 0) on += tick
    else off += tick
  }
  return { on, off }
}

/** Just outside the scale. A label on the left ends there and one on the right begins. */
export const labelAt = (turn: number): [x: string, y: string] =>
  at(DIAL.radius + 7, turn).split(' ') as [string, string]

/** Points at zero, along the baseline to the left, and is turned from there. */
export const NEEDLE = (() => {
  const { cx, cy, radius, width } = DIAL
  const reach = radius - width * 0.082
  const tip = cx - reach
  return `M${cx - reach * 0.48} ${cy - 2.4}L${tip + 1.4} ${cy - 1.3}a1.3 1.3 0 0 0 0 2.6L${cx - reach * 0.48} ${cy + 2.4}Z`
})()

export const needleTurn = (value: number): string => `rotate(${(value * 180).toFixed(2)}deg)`
