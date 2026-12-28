import { core } from './core'
import { more } from './more'

/** Every word in the app. Short, specific, and in the order a driver would ask. */
export const en = { ...core, ...more }

type Words<T> = { [K in keyof T]: T[K] extends string ? string : Words<T[K]> }
/** What every other language has to have: the same keys, all of them. */
export type Copy = Words<typeof en>
