import { isId } from '@kete/shared'
import type { Env } from './env.ts'
import { HttpError, json, readBytes, sniffMime } from './http.ts'
import type { User } from './session.ts'

/**
 * Receipts, papers and cut-outs in R2, private to a garage. Ids are minted on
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
  const taken = await env.DB.prepare('SELECT garage_id FROM media WHERE id = ?1')
    .bind(id)
    .first<{ garage_id: string }>()
  if (taken && taken.garage_id !== garageId) throw new HttpError(409, 'conflict')
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM media WHERE garage_id = ?1')
    .bind(garageId)
    .first<{ n: number }>()
  if (!taken && (row?.n ?? 0) >= MAX_FILES) throw new HttpError(409, 'media_full')
  await env.MEDIA.put(keyOf(garageId, id), bytes, { httpMetadata: { contentType: mime } })
  await env.DB.prepare(
    `INSERT INTO media (id, garage_id, mime, bytes, created_by, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT (id) DO UPDATE SET mime = excluded.mime, bytes = excluded.bytes`,
  )
    .bind(id, garageId, mime, bytes.byteLength, user.id, Date.now())
    .run()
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

/**
 * The owner's own car, lifted out of its photo to park in front of the dial.
 * Cloudflare Images finds the subject; what comes back is a transparent WebP.
 */
export async function cutOut(
  request: Request,
  env: Env,
  garageId: string,
  id: string,
  user: User,
): Promise<Response> {
  check(garageId, id)
  await requireMember(env, garageId, user)
  if (!env.IMAGES) throw new HttpError(503, 'cutout_unavailable')
  const bytes = await readBytes(request, MAX_BYTES)
  const mime = sniffMime(bytes)
  if (!mime?.startsWith('image/')) throw new HttpError(415, 'unsupported_type')
  let out: Uint8Array
  try {
    const result = await env.IMAGES.input(
      new Response(bytes as unknown as BodyInit).body as ReadableStream<Uint8Array>,
    )
      .transform({ width: 1400, fit: 'scale-down' })
      .transform({ segment: 'foreground' } as ImageTransform)
      .transform({ width: 1100, fit: 'scale-down', trim: 'border' } as unknown as ImageTransform)
      .output({ format: 'image/webp', quality: 82 })
    out = new Uint8Array(await result.response().arrayBuffer())
  } catch (error) {
    console.error('[kete-api] cut-out failed', error instanceof Error ? error.message : error)
    throw new HttpError(502, 'cutout_failed')
  }
  await store(env, garageId, id, out, 'image/webp', user)
  return new Response(out as BodyInit, {
    headers: { 'content-type': 'image/webp', 'cache-control': 'no-store' },
  })
}

/** Everything a garage stored, deleted a page at a time. */
export async function deleteGarageMedia(env: Env, garageId: string): Promise<void> {
  const prefix = `g/${garageId}/`
  for (;;) {
    const page = await env.MEDIA.list({ prefix, limit: 1000 })
    if (page.objects.length) await env.MEDIA.delete(page.objects.map((o) => o.key))
    if (!page.truncated) return
  }
}
