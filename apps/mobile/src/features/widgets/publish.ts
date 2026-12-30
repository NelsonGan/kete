import { getWidgetsModule } from '@modules/kete-widgets'

let written: string | null = null

/** Redraws the widgets, unless they already show exactly this. `files` are the pictures in it. */
export function publishWidgets(document: string, files: Record<string, string>): void {
  if (document === written) return
  getWidgetsModule()?.setSnapshot(document, files)
  written = document
}

/** The next person to sign in on this phone must not find somebody else's car. */
export function clearWidgets(): void {
  getWidgetsModule()?.clearSnapshot()
  written = null
}
