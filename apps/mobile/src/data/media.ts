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
let account = ''
const MAX_TRIES = 8
const DAY = 86_400_000
/** The server takes no more than this. Photos are made far smaller; a PDF is sent as it is. */
const MAX_BYTES = 12 * 1024 * 1024
export class MediaTooLarge extends Error {}

/** Photos picked for a form that has not been saved, and when. */
const staged = createJsonStore<Record<string, number>>('kete-staged', (stored) =>
  stored && typeof stored === 'object' ? (stored as Record<string, number>) : {},
)
const STAGING = 'staged'

let era = 0
let garages: Set<string> | null = null
export function selectMediaAccount(id: string | null): void {
  era++
  account = id ?? ''
  garages = null
}

const root = (id = account) => new Directory(Paths.document, 'media', id)
function fileOf(garage: string, id: string): File {
  if (!account) throw new Error('signed out')
  const directory = new Directory(root(), garage)
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true })
  return new File(directory, id)
}

/** Check the disk too: the last pull may have finished just before the app closed. */
export function keepGarageMedia(ids: string[]): void {
  garages = new Set(ids)
  const directory = root()
  if (!account) return
  if (directory.exists) {
    for (const child of directory.list()) {
      if (child.name !== STAGING && !garages.has(child.name)) child.delete()
    }
  }
  const before = queue.get(account)
  const kept = before.filter((upload) => garages?.has(upload.garage))
  if (before.length !== kept.length) queue.set(account, kept)
}

const listeners = new Set<() => void>()
const tell = () => {
  for (const listener of listeners) listener()
}

function localUri(garage: string | null, id: string): string | null {
  if (!account) return null
  const where = id in staged.get(account) ? STAGING : garage
  if (!where || (where !== STAGING && garages && !garages.has(where))) return null
  const file = fileOf(where, id)
  return file.exists ? file.uri : null
}

const fetching = new Set<string>()
async function fetchOnce(garage: string, id: string): Promise<void> {
  if (!account || !isOnline() || (garages && !garages.has(garage))) return
  const file = fileOf(garage, id)
  if (fetching.has(file.uri)) return
  fetching.add(file.uri)
  const started = era
  const part = fileOf(garage, `${id}.part`)
  try {
    if (part.exists) part.delete()
    await File.downloadFileAsync(`${env.apiUrl}/v1/media/${garage}/${id}`, part, {
      headers: authHeader(),
    })
    if (started !== era || (garages && !garages.has(garage))) {
      if (part.exists) part.delete()
      return
    }
    part.move(file)
    tell()
  } catch {
    if (part.exists) part.delete()
  } finally {
    fetching.delete(file.uri)
  }
}

export function useMediaUri(garage: string | null, id: string | null): string | null {
  const [, refresh] = useState(0)
  const uri = id ? localUri(garage, id) : null
  useEffect(() => {
    if (!id || uri || !garage) return
    const listener = () => refresh((n) => n + 1)
    listeners.add(listener)
    void fetchOnce(garage, id)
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
  source.copy(fileOf(STAGING, id))
  staged.set(account, { ...staged.get(account), [id]: Date.now() })
  return id
}

/** Queues the photos of a row that was just saved, if they are new. */
export function sendMedia(garage: string, ids: readonly string[]): void {
  const waiting = staged.get(account)
  const fresh = ids.filter((id) => id in waiting)
  if (!fresh.length) return
  for (const id of fresh) fileOf(STAGING, id).move(fileOf(garage, id))
  queue.set(account, [...queue.get(account), ...fresh.map((id) => ({ garage, id, tries: 0 }))])
  staged.set(
    account,
    Object.fromEntries(Object.entries(waiting).filter(([id]) => !fresh.includes(id))),
  )
  void sendUploads()
}

/** Lets go of photos picked for a form that was closed, once nobody can come back to it. */
export function sweepStaged(): void {
  const all = Object.entries(staged.get(account))
  const kept = all.filter(([, at]) => Date.now() - at < DAY)
  if (kept.length === all.length) return
  staged.set(account, Object.fromEntries(kept))
  for (const [id, at] of all) {
    const file = fileOf(STAGING, id)
    if (Date.now() - at >= DAY && file.exists) file.delete()
  }
}

/** Photos that have not reached the server, and how many of them it kept refusing. */
export function useUnsentMedia(): { waiting: number; stuck: number } {
  const all = queue.useValue(account)
  return { waiting: all.length, stuck: all.filter((u) => u.tries >= MAX_TRIES).length }
}
export const unsentMedia = (): number => queue.get(account).length

export function retryUploads(): void {
  queue.set(
    account,
    queue.get(account).map((u) => ({ ...u, tries: 0 })),
  )
  void sendUploads()
}

let sending = false
let again = false
export async function sendUploads(): Promise<void> {
  if (!account || !isOnline()) return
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
  const started = era
  for (const upload of queue.get(account).filter((u) => u.tries < MAX_TRIES)) {
    if (started !== era) return
    const valid = () => started === era && (!garages || garages.has(upload.garage))
    if (!valid()) continue
    const file = fileOf(upload.garage, upload.id)
    const drop = () =>
      queue.set(
        account,
        queue.get(account).filter((u) => u.id !== upload.id),
      )
    if (!file.exists) {
      drop()
      continue
    }
    try {
      const bytes = await file.bytes()
      if (!valid()) continue
      await request(`/v1/media/${upload.garage}/${upload.id}`, {
        method: 'PUT',
        body: bytes as unknown as BodyInit,
        headers: { 'content-type': 'application/octet-stream' },
        timeoutMs: 60_000,
      })
      if (valid()) drop()
    } catch (error) {
      if (!valid()) continue
      if (error instanceof ApiError && (error.offline || error.status === 401)) return
      const tries = upload.tries + 1
      // Kept, and said in Settings: this may be the only copy there is.
      if (tries === MAX_TRIES) reportError(error, { where: 'upload', tries })
      queue.set(
        account,
        queue.get(account).map((u) => (u.id === upload.id ? { ...u, tries } : u)),
      )
    }
  }
}

/** A photo small enough to read quickly and large enough to read digits off. */
export async function photoForReading(uri: string): Promise<Uint8Array> {
  return (await shrink(uri, 1280)).bytes()
}

export function forgetMedia(userId: string): void {
  if (account === userId) era++
  queue.remove(userId)
  staged.remove(userId)
  const directory = root(userId)
  if (directory.exists) directory.delete()
}
