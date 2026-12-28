import { newId } from '@kete/shared'
import { Directory, File, Paths } from 'expo-file-system'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { useEffect, useState } from 'react'
import { env } from '@/lib/env'
import { reportError } from '@/lib/errors'
import { isOnline } from '@/lib/online'
import { createJsonStore } from '@/lib/store'
import { ApiError, authHeader, request } from './api'

/**
 * Photos of receipts and papers. Kept on the phone, so they open with no signal,
 * and sent when there is one.
 *
 * A photo is only on the phone (`staged`) until something is saved with it. Closing
 * the form leaves nothing on the server.
 */
interface Upload {
  garage: string
  id: string
  tries: number
}
const queue = createJsonStore<Upload[]>('kete-uploads', (stored) =>
  Array.isArray(stored) ? (stored as Upload[]) : [],
)
const QUEUE = 'queue'
const MAX_TRIES = 8
const DAY = 86_400_000
/** The server takes no more than this. Photos are made far smaller; a PDF is sent as it is. */
const MAX_BYTES = 12 * 1024 * 1024
export class MediaTooLarge extends Error {}

/** Photos picked for a form that has not been saved, and when. */
const staged = createJsonStore<Record<string, number>>('kete-staged', (stored) =>
  stored && typeof stored === 'object' ? (stored as Record<string, number>) : {},
)
const STAGED = 'all'

function folder(): Directory {
  const directory = new Directory(Paths.document, 'media')
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true })
  return directory
}
const fileOf = (id: string) => new File(folder(), id)

const known = new Map<string, string>()
const listeners = new Set<() => void>()
const tell = () => {
  for (const listener of listeners) listener()
}

function localUri(id: string): string | null {
  const found = known.get(id)
  if (found) return found
  const file = fileOf(id)
  if (!file.exists) return null
  known.set(id, file.uri)
  return file.uri
}

/** Counts the accounts that have left, so a photo still on its way for one is dropped. */
let era = 0

const fetching = new Map<string, Promise<void>>()
function fetchOnce(garage: string, id: string): void {
  if (fetching.has(id) || !isOnline()) return
  const started = era
  const work = (async () => {
    const part = new File(folder(), `${id}.part`)
    try {
      if (part.exists) part.delete()
      await File.downloadFileAsync(`${env.apiUrl}/v1/media/${garage}/${id}`, part, {
        headers: authHeader(),
      })
      if (started !== era) {
        part.delete()
        return
      }
      // Renamed only when whole, so half a file is never taken for a photo.
      part.move(fileOf(id))
      known.set(id, fileOf(id).uri)
      tell()
    } catch {
      if (part.exists) part.delete()
    } finally {
      fetching.delete(id)
    }
  })()
  fetching.set(id, work)
}

/** Where a photo is on this phone, or null while it is fetched. */
export function useMediaUri(garage: string | null, id: string | null): string | null {
  const [, refresh] = useState(0)
  const uri = id ? localUri(id) : null
  useEffect(() => {
    if (!id || uri || !garage) return
    const listener = () => refresh((n) => n + 1)
    listeners.add(listener)
    fetchOnce(garage, id)
    return () => void listeners.delete(listener)
  }, [garage, id, uri])
  return uri
}

/** Shrinks a photo to what is worth keeping: readable small print, a few hundred KB. */
async function shrink(uri: string, edge: number): Promise<File> {
  const picture = await ImageManipulator.manipulate(uri).renderAsync()
  const longest = Math.max(picture.width, picture.height)
  const sized =
    longest > edge
      ? await ImageManipulator.manipulate(uri)
          .resize(picture.width >= picture.height ? { width: edge } : { height: edge })
          .renderAsync()
      : picture
  const saved = await sized.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 })
  return new File(saved.uri)
}

/** Keeps a photo or a PDF on the phone and answers with its id, for the row it is saved with. */
export async function keepMedia(uri: string, pdf = false): Promise<string> {
  const started = era
  const source = pdf ? new File(uri) : await shrink(uri, 1800)
  if (started !== era) throw new Error('signed out')
  if ((source.size ?? 0) > MAX_BYTES) throw new MediaTooLarge()
  const id = newId()
  source.copy(fileOf(id))
  known.set(id, fileOf(id).uri)
  staged.set(STAGED, { ...staged.get(STAGED), [id]: Date.now() })
  return id
}

/** Queues the photos of a row that was just saved, if they are new. */
export function sendMedia(garage: string, ids: readonly string[]): void {
  const waiting = staged.get(STAGED)
  const fresh = ids.filter((id) => id in waiting)
  if (!fresh.length) return
  queue.set(QUEUE, [...queue.get(QUEUE), ...fresh.map((id) => ({ garage, id, tries: 0 }))])
  staged.set(
    STAGED,
    Object.fromEntries(Object.entries(waiting).filter(([id]) => !fresh.includes(id))),
  )
  void sendUploads()
}

/** Lets go of photos picked for a form that was closed, once nobody can come back to it. */
export function sweepStaged(): void {
  const all = Object.entries(staged.get(STAGED))
  const kept = all.filter(([, at]) => Date.now() - at < DAY)
  if (kept.length === all.length) return
  staged.set(STAGED, Object.fromEntries(kept))
  for (const [id, at] of all) {
    const file = fileOf(id)
    if (Date.now() - at >= DAY && file.exists) file.delete()
  }
}

/** Photos that have not reached the server, and how many of them it kept refusing. */
export function useUnsentMedia(): { waiting: number; stuck: number } {
  const all = queue.useValue(QUEUE)
  return { waiting: all.length, stuck: all.filter((u) => u.tries >= MAX_TRIES).length }
}
export const unsentMedia = (): number => queue.get(QUEUE).length

export function retryUploads(): void {
  queue.set(
    QUEUE,
    queue.get(QUEUE).map((u) => ({ ...u, tries: 0 })),
  )
  void sendUploads()
}

let sending = false
let again = false
export async function sendUploads(): Promise<void> {
  if (!isOnline()) return
  if (sending) {
    again = true
    return
  }
  sending = true
  try {
    do {
      again = false
      await sendWaiting()
    } while (again)
  } finally {
    sending = false
  }
}

async function sendWaiting(): Promise<void> {
  for (const upload of queue.get(QUEUE).filter((u) => u.tries < MAX_TRIES)) {
    const file = fileOf(upload.id)
    const drop = () =>
      queue.set(
        QUEUE,
        queue.get(QUEUE).filter((u) => u.id !== upload.id),
      )
    if (!file.exists) {
      drop()
      continue
    }
    try {
      await request(`/v1/media/${upload.garage}/${upload.id}`, {
        method: 'PUT',
        body: (await file.bytes()) as unknown as BodyInit,
        headers: { 'content-type': 'application/octet-stream' },
        timeoutMs: 60_000,
      })
      drop()
    } catch (error) {
      if (error instanceof ApiError && (error.offline || error.status === 401)) return
      const tries = upload.tries + 1
      // Kept, and said in Settings: this may be the only copy there is.
      if (tries === MAX_TRIES) reportError(error, { where: 'upload', tries })
      queue.set(
        QUEUE,
        queue.get(QUEUE).map((u) => (u.id === upload.id ? { ...u, tries } : u)),
      )
    }
  }
}

/** A photo small enough to read quickly and large enough to read digits off. */
export async function photoForReading(uri: string): Promise<Uint8Array> {
  return (await shrink(uri, 1280)).bytes()
}

export function forgetMedia(): void {
  era += 1
  known.clear()
  queue.remove(QUEUE)
  staged.remove(STAGED)
  const directory = new Directory(Paths.document, 'media')
  if (directory.exists) directory.delete()
}
