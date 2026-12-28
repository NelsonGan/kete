import type { ReminderChoices } from '@kete/shared'
import { createJsonStore } from '@/lib/store'

export interface Choices extends ReminderChoices {
  prices: boolean
}
const DEFAULTS: Choices = { care: true, cover: true, quota: true, odometer: true, prices: false }

const store = createJsonStore<Choices>('kete-reminders', (stored) => ({
  ...DEFAULTS,
  ...(stored && typeof stored === 'object' ? (stored as Partial<Choices>) : {}),
}))
const KEY = 'choices'

export const useChoices = () => store.useValue(KEY)
export const getChoices = () => store.get(KEY)
export const setChoice = (key: keyof Choices, on: boolean) =>
  store.set(KEY, { ...store.get(KEY), [key]: on })
