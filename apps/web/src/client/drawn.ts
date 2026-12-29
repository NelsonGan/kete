let index: Promise<Record<string, string>> | null = null

/** Which looks have a 3D drawing, and the version of each. More are published any day. */
export function drawnCars(): Promise<Record<string, string>> {
  index ??= fetch('/cars/index.json').then((reply) => {
    if (!reply.ok) throw new Error(`${reply.status}`)
    return reply.json()
  })
  // A failure is tried again the next time, and not kept as the answer.
  index.catch(() => {
    index = null
  })
  return index
}

/**
 * Keeps an answer that comes late off the page. Only the last choice is `current`, even
 * after A, B, A, and reasons to fetch one drawing that overlap fetch it once.
 */
export function drawingChanges<T>() {
  let revision = 0
  let last = ''
  let pending: { look: string; done: Promise<T> } | null = null
  /** `choice` is the look and all else that was chosen with it. Asking again is no change. */
  return (look: string, choice: string) => {
    if (choice !== last) revision += 1
    last = choice
    const mine = revision
    return {
      current: () => mine === revision,
      async load(start: () => Promise<T>) {
        if (pending?.look !== look) pending = { look, done: start() }
        const { done } = pending
        try {
          return await done
        } finally {
          if (pending?.done === done) pending = null
        }
      },
    }
  }
}
