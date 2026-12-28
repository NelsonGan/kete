/** Told by the link that opens the app after a share, for an app that was already open. */
let listener: (() => void) | null = null

export const shareArrived = () => listener?.()

export function onShareArrived(listen: () => void): () => void {
  listener = listen
  return () => {
    if (listener === listen) listener = null
  }
}
