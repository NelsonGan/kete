import { getWidgetsModule } from '@modules/kete-widgets'
import { reportError } from '@/lib/errors'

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
