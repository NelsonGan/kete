import { core } from './core'
import { more } from './more'

/** Every word in the app. Short, specific, and in the order a driver would ask. */
export const en = { ...core, ...more }

/** Malay and Chinese use the other form for every count. */
export type Words<T> = {
  [K in keyof T as K extends `${string}_one` ? never : K]: T[K] extends string
    ? string
    : Words<T[K]>
}
export type Copy = Words<typeof en>
