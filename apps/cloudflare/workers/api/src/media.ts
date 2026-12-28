import { isId } from '@kete/shared'
import type { Env } from './env.ts'
import { HttpError, json, readBytes, sniffMime } from './http.ts'
import type { User } from './session.ts'

/**
 * Receipts and papers in R2, private to a garage. Ids are minted on
 * the phone, so a photo taken with no signal already has the name the entry
 * refers to, and sending it twice stores it once.
 */
const MAX_BYTES = 12 * 1024 * 1024
const MAX_FILES = 5_000
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']

const keyOf = (garageId: string, id: string) => `g/${garageId}/${id}`

function check(garageId: string, id: string): void {
  if (!isId(garageId) || !isId(id)) throw new HttpError(404, 'not_found')
}

async function requireMember(env: Env, garageId: string, user: User): Promise<void> {
  const member = await env.DB.prepare(
    'SELECT 1 AS yes FROM garage_member WHERE garage_id = ?1 AND user_id = ?2',
  )
    .bind(garageId, user.id)
    .first()
  if (!member) throw new HttpError(404, 'not_found')
}

async function store(
  env: Env,
  garageId: string,
  id: string,
  bytes: Uint8Array,
  mime: string,
  user: User,
): Promise<void> {
  // Reserve the id before writing to R2. Even an interrupted upload then has
  // a record for cleanup, and two garages cannot claim the same id.
  const inserted = await env.DB.prepare(
    `INSERT INTO media (id, garage_id, mime, bytes, created_by, created_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6
     WHERE (SELECT COUNT(*) FROM media WHERE garage_id = ?2) < ?7
     ON CONFLICT (id) DO NOTHING`,
  )
    .bind(id, garageId, mime, bytes.byteLength, user.id, Date.now(), MAX_FILES)
    .run()
  if (!inserted.meta.changes) {
    const existing = await env.DB.prepare('SELECT garage_id FROM media WHERE id = ?1')
      .bind(id)
      .first<{ garage_id: string }>()
    if (!existing) throw new HttpError(409, 'media_full')
    if (existing.garage_id !== garageId) throw new HttpError(409, 'conflict')
  }
  const key = keyOf(garageId, id)
  const created = await env.MEDIA.put(key, bytes, {
    onlyIf: new Headers({ 'If-None-Match': '*' }),
    httpMetadata: { contentType: mime },
  })
  if (!created) {
    const stored = await env.MEDIA.get(key)
    const original = stored && new Uint8Array(await stored.arrayBuffer())
    if (!original || original.length !== bytes.length || bytes.some((b, i) => original[i] !== b)) {
      throw new HttpError(409, 'conflict')
    }
  } else if (!inserted.meta.changes) {
    // This request completed an interrupted or concurrent reservation.
    await env.DB.prepare('UPDATE media SET mime=?1, bytes=?2 WHERE id=?3 AND garage_id=?4')
      .bind(mime, bytes.length, id, garageId)
      .run()
  }
}

export async function putMedia(
  request: Request,
  env: Env,
  garageId: string,
  id: string,
  user: User,
): Promise<Response> {
  check(garageId, id)
  await requireMember(env, garageId, user)
  const bytes = await readBytes(request, MAX_BYTES)
  const mime = sniffMime(bytes)
  if (!mime || !TYPES.includes(mime)) throw new HttpError(415, 'unsupported_type')
  await store(env, garageId, id, bytes, mime, user)
  return json({ ok: true })
}

export async function getMedia(
  env: Env,
  garageId: string,
  id: string,
  user: User,
): Promise<Response> {
  check(garageId, id)
  await requireMember(env, garageId, user)
  const object = await env.MEDIA.get(keyOf(garageId, id))
  if (!object) throw new HttpError(404, 'not_found')
  return new Response(object.body, {
    headers: {
      'content-type': object.httpMetadata?.contentType ?? 'application/octet-stream',
      // A file never changes under its id, but it is somebody's licence: the
      // phone may keep it, nothing in between may.
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  })
}
