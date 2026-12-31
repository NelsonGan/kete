import { env } from '@/lib/env'

/** A request that did not work, with the server's own word for why. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly body: Record<string, unknown>

  constructor(status: number, code: string, body: Record<string, unknown> = {}) {
    super(code)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.body = body
  }

  /** No connection, or nobody answered. Worth trying again later, by itself. */
  get offline(): boolean {
    return this.status === 0
  }
}

let token: string | null = null
let onSignedOut: (() => void) | null = null

export function setToken(next: string | null): void {
  token = next
}
export const authHeader = (): Record<string, string> =>
  token ? { authorization: `Bearer ${token}` } : {}

/** Called when the server no longer knows this session. */
export function whenSignedOut(handler: (() => void) | null): void {
  onSignedOut = handler
}

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  json?: unknown
  body?: BodyInit
  headers?: Record<string, string>
  timeoutMs?: number
  signal?: AbortSignal
}

export async function request(path: string, options: Options = {}): Promise<Response> {
  // Whose request this is. An answer that comes back after somebody else has signed in
  // must not sign them out.
  const asked = token
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 15_000)
  options.signal?.addEventListener('abort', () => controller.abort())
  let response: Response
  try {
    response = await fetch(`${env.apiUrl}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        ...authHeader(),
        ...(options.json === undefined ? {} : { 'content-type': 'application/json' }),
        ...options.headers,
      },
      body: options.json === undefined ? options.body : JSON.stringify(options.json),
      signal: controller.signal,
    })
  } catch {
    throw new ApiError(0, 'offline')
  } finally {
    clearTimeout(timer)
  }
  if (response.ok) return response
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>
  const code = typeof body.error === 'string' ? body.error : String(body.code ?? 'server_error')
  if (response.status === 401 && asked && asked === token) onSignedOut?.()
  throw new ApiError(response.status, code, body)
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const response = await request(path, options)
  return (await response.json()) as T
}

/** Asked later, says whether whoever is signed in now is still signed in then. */
export function sessionGuard(): () => boolean {
  const who = authHeader().authorization
  return () => who !== undefined && who === authHeader().authorization
}
