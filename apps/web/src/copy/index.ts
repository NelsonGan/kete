import type { Language } from '../site.ts'
import { type Copy, en } from './en.ts'
import { ms } from './ms.ts'
import { zh } from './zh.ts'

export const copies: Record<Language, Copy> = { en, ms, zh }
