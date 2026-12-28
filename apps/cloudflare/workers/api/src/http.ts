const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...HEADERS, ...headers } })
}

/** An answer the app can act on. `code` is part of the contract; never reword one. */
export class HttpError extends Error {
  readonly status: number
  readonly code: string
  readonly extra: Record<string, unknown>

  constructor(status: number, code: string, extra: Record<string, unknown> = {}) {
    super(code)
    this.status = status
    this.code = code
    this.extra = extra
  }

  toResponse(): Response {
    return json({ error: this.code, ...this.extra }, this.status)
  }
}

/** The JSON body, refused unread when it is too large to be one of ours. */
export async function readJson<T>(request: Request, maxBytes = 16_384): Promise<T> {
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes) {
    throw new HttpError(413, 'too_large')
  }
  const text = await request.text()
  if (text.length > maxBytes) throw new HttpError(413, 'too_large')
  try {
    const value: unknown = JSON.parse(text)
    if (typeof value !== 'object' || value === null) throw new Error('not an object')
    return value as T
  } catch {
    throw new HttpError(400, 'bad_json')
  }
}

/** Reads a binary body up to a limit, without trusting Content-Length. */
export async function readBytes(request: Request, maxBytes: number): Promise<Uint8Array> {
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes) {
    throw new HttpError(413, 'too_large')
  }
  if (!request.body) throw new HttpError(400, 'empty')
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength
    if (size > maxBytes) throw new HttpError(413, 'too_large')
    chunks.push(chunk)
  }
  if (size === 0) throw new HttpError(400, 'empty')
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

/** What the bytes are, from their first few. A client's Content-Type is only a claim. */
export function sniffMime(bytes: Uint8Array): string | null {
  const at = (i: number) => bytes[i] ?? -1
  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return 'image/jpeg'
  if (at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47) return 'image/png'
  if (at(0) === 0x25 && at(1) === 0x50 && at(2) === 0x44 && at(3) === 0x46) return 'application/pdf'
  const riff = String.fromCharCode(at(0), at(1), at(2), at(3))
  const webp = String.fromCharCode(at(8), at(9), at(10), at(11))
  if (riff === 'RIFF' && webp === 'WEBP') return 'image/webp'
  return null
}
