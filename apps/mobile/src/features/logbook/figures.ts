import type { UseMark } from '@kete/shared'

/** The colour a figure's distance from the average is written in. */
export const MARK_TONE = { better: 'ok', worse: 'bad', usual: 'ink2' } as const satisfies Record<
  UseMark,
  string
>

/** `+1.2` or `−0.9`, with a real minus sign. */
export const signed = (by: number): string => `${by > 0 ? '+' : '−'}${Math.abs(by).toFixed(1)}`
