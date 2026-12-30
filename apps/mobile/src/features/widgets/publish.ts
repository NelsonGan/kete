import { getWidgetsModule } from '@modules/kete-widgets'
import { AppState } from 'react-native'
import { reportError } from '@/lib/errors'

const PAUSE = 3_000

/**
 * Once, after a pause, or at once when the app is left: a phone stops its timers then,
 * and somebody who has just saved where they parked looks at the home screen next.
 */
export function soon(publish: () => void): () => void {
  const stop = () => {
    clearTimeout(timer)
    left.remove()
  }
  const now = () => {
    stop()
    publish()
  }
  const timer = setTimeout(now, PAUSE)
  const left = AppState.addEventListener('change', (state) => state !== 'active' && now())
  return stop
}

let written: string | null = null

/** Redraws the widgets, unless they already show exactly this. `files` are the pictures in it. */
export function publishWidgets(document: string, files: Record<string, string>): void {
  if (document === written) return
  written = document
  getWidgetsModule()
    ?.setSnapshot(document, files)
    .catch((error) => {
      // Not on the home screen after all, so the next change tries again.
      if (written === document) written = null
      reportError(error, { where: 'publish widgets' })
    })
}

/** The next person to sign in on this phone must not find somebody else's car. */
export function clearWidgets(): void {
  written = null
  getWidgetsModule()
    ?.clearSnapshot()
    .catch((error) => reportError(error, { where: 'clear widgets' }))
}
