import { type WidgetKind, type WidgetPrefs, widgetPrefs } from '@kete/shared'
import { createJsonStore } from '@/lib/store'

/** How this phone wants its widgets. Nobody else's home screen follows it. */
const store = createJsonStore<WidgetPrefs>('kete-widgets', widgetPrefs)
const KEY = 'prefs'

export const useWidgetPrefs = () => store.useValue(KEY)
export function setWidget<K extends WidgetKind>(kind: K, change: Partial<WidgetPrefs[K]>): void {
  const now = store.get(KEY)
  store.set(KEY, { ...now, [kind]: { ...now[kind], ...change } })
}
export const forgetWidgets = () => store.remove(KEY)
