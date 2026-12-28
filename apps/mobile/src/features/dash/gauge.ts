import type { Gauge } from '@kete/shared'
import type { DialLabel } from '@/ui'

const nice = (raw: number): number => {
  const power = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw * 0.999) ?? raw
}

/** Two or three round numbers around the dial, for the eye to read off. */
export function gaugeLabels(gauge: Gauge): DialLabel[] {
  if (gauge.kind === 'battery') return [25, 75].map((n) => ({ at: n / 100, text: String(n) }))
  const full = gauge.kind === 'quota' ? gauge.quotaMl / 1000 : gauge.fullKm
  if (full <= 0) return []
  const step = nice(full / 4)
  const all: DialLabel[] = []
  for (let n = step; n < full * 0.95; n += step)
    all.push({ at: n / full, text: String(Math.round(n)) })
  // Straight up is where the needle and the number above the dial already are.
  return all.filter((label) => Math.abs(label.at - 0.5) > 0.06)
}
