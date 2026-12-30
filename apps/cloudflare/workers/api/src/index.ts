import { networkOf } from '../../network.ts'
import { accountInfo, deleteAccount, updateAccount } from './account.ts'
import { keepAppleToken } from './apple.ts'
import { canMail, getAuth, isReviewer, mailed } from './auth.ts'
import { proUsers, refreshIfStale, refreshSubscription, revenueCatWebhook } from './billing.ts'
import type { Env } from './env.ts'
import {
  acceptInvite,
  createInvite,
  type Membership,
  membershipSql,
  previewInvite,
  removeMember,
} from './garages.ts'
import { HttpError, json, readJson } from './http.ts'
import { takeDaily } from './limits.ts'
import { getMedia, putMedia } from './media.ts'
import { documentPage, homePage, iconFile, joinPage } from './pages.ts'
import { nearby, searchPlaces } from './places.ts'
import { referenceData } from './reference.ts'
import { scan } from './scan.ts'
import { authenticate, SESSION_USER, type User } from './session.ts'
import { mutate, pull, readCursor } from './sync.ts'
import { carFile, mapAsset, tile } from './tiles.ts'
import { weather } from './weather.ts'

/**
 * Kete's API.
 *
 * `PUBLIC` answers anybody and is cached where it can be. `PRIVATE` needs the
 * session token and is never cached. Better Auth is reachable only through the
 * routes in `AUTH_ROUTES`: everything else it mounts (password reset, session
 * lists, account linking) stays shut.
 */
interface PublicContext {
  request: Request
  env: Env
  ctx: ExecutionContext
  url: URL
  params: string[]
}
interface PrivateContext extends PublicContext {
  user: User
  memberships: Membership[]
}
type Route<C> = [method: string, path: RegExp, handle: (c: C) => Promise<Response> | Response]

const PUBLIC: Route<PublicContext>[] = [
  ['GET', /^\/$/, ({ env }) => homePage(env)],
  [
    'GET',
    /^\/(privacy|terms|delete-account)$/,
    ({ params, request }) =>
      documentPage(params[0] as string, request.headers.get('accept-language')),
  ],
  ['GET', /^\/icon\.svg$/, () => iconFile()],
  ['GET', /^\/join\/([^/]+)$/, ({ params }) => joinPage(params[0] as string)],
  ['GET', /^\/v1\/reference$/, ({ env }) => referenceData(env)],
  ['GET', /^\/v1\/methods$/, ({ env }) => signInMethods(env)],
  [
    'GET',
    /^\/v1\/places\/([a-z]+)\/([\d:-]+)$/,
    async ({ env, request, params }) => {
      await limitReads(env, request)
      return nearby(env, params[0] as string, params[1] as string)
    },
  ],
  [
    'GET',
    /^\/v1\/places$/,
    async ({ env, request, url }) => {
      await limitReads(env, request)
      return searchPlaces(env, url.searchParams.get('q') ?? '', url.searchParams.get('kind'))
    },
  ],
  ['GET', /^\/v1\/weather\/([\d:-]+)$/, ({ env, params }) => weather(env, params[0] as string)],
  [
    'GET',
    /^\/tiles\/(\d+)\/(\d+)\/(\d+)\.mvt$/,
    ({ env, params }) => tile(env, Number(params[0]), Number(params[1]), Number(params[2])),
  ],
  ['GET', /^\/map\/(.+)$/, ({ env, params }) => mapAsset(env, decoded(params[0] as string))],
  ['GET', /^\/cars\/([^/]+)$/, ({ env, params }) => carFile(env, params[0] as string)],
  [
    'GET',
    /^\/v1\/invites\/([^/]+)$/,
    async ({ env, request, params }) => {
      await limitIp(env, request)
      return json(await previewInvite(env, params[0] as string))
    },
  ],
  [
    'POST',
    /^\/v1\/revenuecat$/,
    async ({ env, request }) => json(await revenueCatWebhook(request, env)),
  ],
]

// Keep the shared allowance for older apps. Buying and restoring depend on
// the owner's own entitlement, including gifted access and renewal grace.
async function accountResponse(env: Env, user: User, memberships: Membership[]) {
  const account = await accountInfo(env, user)
  const shared = memberships.some((m) => m.owner_id !== user.id)
  const personalPro = account.pro && (!shared || (await proUsers(env, [user.id])).has(user.id))
  return json({ ...account, personalPro })
}

const PRIVATE: Route<PrivateContext>[] = [
  [
    'GET',
    /^\/v1\/sync$/,
    async ({ env, user, memberships, url }) =>
      json(await pull(env, user, memberships, readCursor(url.searchParams.get('cursor')))),
  ],
  [
    'POST',
    /^\/v1\/mutate$/,
    async ({ env, request, memberships }) => {
      const body = await readJson<{ ops?: unknown }>(request, 2 * 1024 * 1024)
      return json({ results: await mutate(env, memberships, body.ops) })
    },
  ],
  [
    'GET',
    /^\/v1\/account$/,
    async ({ env, ctx, user, memberships }) => {
      await refreshIfStale(env, user.id, ctx)
      return accountResponse(env, user, memberships)
    },
  ],
  [
    'PATCH',
    /^\/v1\/account$/,
    async ({ env, request, user }) => {
      await updateAccount(request, env, user)
      return json({ ok: true })
    },
  ],
  [
    'DELETE',
    /^\/v1\/account$/,
    async ({ env, user }) => {
      await deleteAccount(env, user)
      return json({ ok: true })
    },
  ],
  // Right after a purchase, so the app does not wait for the webhook.
  [
    'POST',
    /^\/v1\/account\/purchased$/,
    async ({ env, user, memberships }) => {
      await refreshSubscription(env, user.id)
      return accountResponse(env, user, memberships)
    },
  ],
  [
    'POST',
    /^\/v1\/account\/apple$/,
    async ({ env, request, user }) => {
      const { code } = await readJson<{ code?: unknown }>(request)
      return json({ ok: typeof code === 'string' && (await keepAppleToken(env, user.id, code)) })
    },
  ],
  ['POST', /^\/v1\/scan$/, async ({ env, request, user }) => json(await scan(request, env, user))],
  [
    'PUT',
    /^\/v1\/media\/([^/]+)\/([^/]+)$/,
    ({ env, request, user, params }) =>
      putMedia(request, env, params[0] as string, params[1] as string, user),
  ],
  [
    'GET',
    /^\/v1\/media\/([^/]+)\/([^/]+)$/,
    ({ env, user, params }) => getMedia(env, params[0] as string, params[1] as string, user),
  ],
  [
    'POST',
    /^\/v1\/garages\/([^/]+)\/invite$/,
    async ({ env, user, params, url }) =>
      json(await createInvite(env, params[0] as string, user, url.searchParams.has('new'))),
  ],
  [
    'DELETE',
    /^\/v1\/garages\/([^/]+)\/members\/([^/]+)$/,
    async ({ env, user, params }) => {
      await removeMember(env, params[0] as string, params[1] as string, user)
      return json({ ok: true })
    },
  ],
  [
    'POST',
    /^\/v1\/invites\/([^/]+)\/accept$/,
    async ({ env, user, params }) => json(await acceptInvite(env, params[0] as string, user)),
  ],
]

const AUTH_ROUTES: Record<string, 'GET' | 'POST'> = {
  '/api/auth/sign-in/social': 'POST',
  '/api/auth/email-otp/send-verification-otp': 'POST',
  '/api/auth/sign-in/email-otp': 'POST',
  '/api/auth/sign-out': 'POST',
}
const SEND_CODE = '/api/auth/email-otp/send-verification-otp'
const ENTER_CODE = '/api/auth/sign-in/email-otp'

function signInMethods(env: Env): Response {
  return json({ apple: true, google: Boolean(env.GOOGLE_CLIENT_IDS), email: canMail(env) }, 200, {
    'cache-control': 'public, max-age=300',
  })
}

const clientNetwork = (request: Request) =>
  networkOf(request.headers.get('cf-connecting-ip') ?? 'unknown')

/** Reads that reach the database. An answer already at the edge never gets here. */
async function limitReads(env: Env, request: Request): Promise<void> {
  if (env.API_LIMITER && !(await env.API_LIMITER.limit({ key: clientNetwork(request) })).success) {
    throw new HttpError(429, 'slow_down')
  }
}

function decoded(path: string): string {
  try {
    return decodeURIComponent(path)
  } catch {
    throw new HttpError(404, 'not_found')
  }
}

async function limitIp(env: Env, request: Request): Promise<void> {
  if (
    env.AUTH_LIMITER &&
    !(await env.AUTH_LIMITER.limit({ key: clientNetwork(request) })).success
  ) {
    throw new HttpError(429, 'slow_down')
  }
}

/** Whether a code was compared and was wrong, rather than late, malformed or not looked at. */
async function refusedCode(response: Response): Promise<boolean> {
  if (response.status !== 400) return false
  const body = (await response
    .clone()
    .json()
    .catch(() => null)) as { code?: unknown } | null
  return body?.code === 'INVALID_OTP'
}

/** What has to be true before Better Auth sees a request. */
async function auth(request: Request, env: Env, path: string): Promise<Response> {
  if (AUTH_ROUTES[path] !== request.method) throw new HttpError(404, 'not_found')
  if (request.method === 'POST') await limitIp(env, request)
  if (path === SEND_CODE) {
    const body = await readJson<{ email?: unknown; type?: unknown }>(request.clone() as Request)
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!email || body.type !== 'sign-in') throw new HttpError(400, 'bad_request')
    if (!canMail(env) && !isReviewer(env, email)) throw new HttpError(503, 'email_unavailable')
    // Per address, whoever is asking, so nobody's inbox can be filled.
    if (env.OTP_LIMITER && !(await env.OTP_LIMITER.limit({ key: email })).success) {
      throw new HttpError(429, 'slow_down')
    }
    // Reviewers are never mailed a code, so there is nothing to count.
    if (isReviewer(env, email)) return getAuth(env).handler(request)
    const giveBack = await takeDaily(env, 'code_sent', email)
    const response = await getAuth(env).handler(request)
    if (!mailed.has(request)) await giveBack()
    return response
  }
  if (path === ENTER_CODE) {
    const body = await readJson<{ email?: unknown; otp?: unknown }>(request.clone() as Request)
    if (typeof body.email !== 'string' || typeof body.otp !== 'string') {
      throw new HttpError(400, 'bad_request')
    }
    // Taken before the code is looked at and given back unless it was refused,
    // so only wrong codes count, however many arrive together.
    const giveBack = await takeDaily(env, 'code_failed', body.email.trim().toLowerCase())
    const response = await getAuth(env).handler(request)
    if (!(await refusedCode(response))) await giveBack()
    return response
  }
  return getAuth(env).handler(request)
}

export async function handle(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url)
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/$/, '') : url.pathname
  if (path.startsWith('/api/auth/')) return auth(request, env, path)

  const method = request.method === 'HEAD' ? 'GET' : request.method
  for (const [verb, pattern, run] of PUBLIC) {
    const match = verb === method ? pattern.exec(path) : null
    if (match) return run({ request, env, ctx, url, params: match.slice(1) })
  }
  for (const [verb, pattern, run] of PRIVATE) {
    const match = verb === method ? pattern.exec(path) : null
    if (!match) continue
    const { user, results } = await authenticate(request, env, ctx, (token) => [
      env.DB.prepare(membershipSql(SESSION_USER)).bind(token),
    ])
    if (env.API_LIMITER && !(await env.API_LIMITER.limit({ key: user.id })).success) {
      throw new HttpError(429, 'slow_down')
    }
    const memberships = (results[0]?.results ?? []) as unknown as Membership[]
    return run({ request, env, ctx, url, params: match.slice(1), user, memberships })
  }
  throw new HttpError(404, 'not_found')
}

export default {
  async fetch(request, env, ctx) {
    try {
      return await handle(request, env, ctx)
    } catch (error) {
      if (error instanceof HttpError) return error.toResponse()
      console.error(
        '[kete-api] unhandled',
        request.method,
        new URL(request.url).pathname,
        error instanceof Error ? (error.stack ?? error.message) : error,
      )
      return json({ error: 'server_error' }, 500)
    }
  },
} satisfies ExportedHandler<Env>
