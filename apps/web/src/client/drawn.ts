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
