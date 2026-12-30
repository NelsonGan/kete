import { SUPPORT_EMAIL } from '@kete/shared'
import { BRAND, FONT, iconSvg } from './brand.ts'
import type { Env } from './env.ts'
import { isInviteCode } from './garages.ts'

/**
 * The few pages the API serves itself: what Kete is, and an invite's landing page. Self-contained HTML,
 * no script except the invite's one redirect, no cookies, nothing loaded from
 * anywhere else.
 */
const { night } = BRAND
const SUPPORT = `mailto:${SUPPORT_EMAIL}`

const CSS = `
:root{color-scheme:light dark;--bg:${BRAND.canvas};--card:${BRAND.card};--ink:${BRAND.ink};--ink2:${BRAND.ink2};--line:${BRAND.line}}
@media(prefers-color-scheme:dark){:root{--bg:${night.canvas};--card:${night.card};--ink:${night.ink};--ink2:${night.ink2};--line:${night.line}}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:450 17px/1.55 ${FONT};-webkit-font-smoothing:antialiased}
main{max-width:680px;margin:0 auto;padding:48px 20px 96px}
.card{background:var(--card);border-radius:26px;padding:28px 26px;margin-top:20px}
h1{font-size:clamp(32px,7vw,46px);letter-spacing:-.045em;line-height:1.04;margin:28px 0 12px;font-weight:650}
h2{font-size:20px;letter-spacing:-.02em;margin:30px 0 6px;font-weight:650}h2:first-child{margin-top:0}
p,li{color:var(--ink2)}p{margin:0 0 12px}ul{padding-left:20px;margin:0 0 12px}b{color:var(--ink);font-weight:600}
a{color:inherit;text-underline-offset:3px}.face{background:${BRAND.yellow};color:${BRAND.ink}}.face p{color:rgba(21,24,29,.78)}
.btn{display:inline-block;background:${BRAND.ink};color:#fff;border-radius:29px;padding:16px 26px;font-weight:600;text-decoration:none;margin-top:14px}
footer{margin-top:36px;font-size:15px;color:var(--ink2)}footer a{margin-right:16px}`

function page(
  title: string,
  body: string,
  init: { status?: number; script?: string } = {},
): Response {
  const nonce = init.script ? crypto.randomUUID() : null
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="icon" href="/icon.svg" type="image/svg+xml"><style>${CSS}</style></head><body><main>${iconSvg(56)}${body}<footer><a href="/">Kete</a><a href="https://kete.my/privacy">Privacy</a><a href="https://kete.my/terms">Terms</a><a href="https://kete.my/delete-account">Delete account</a><a href="${SUPPORT}">Help</a><p style="margin-top:16px">Kete is an independent app. It is not affiliated with or endorsed by JPJ, the Ministry of Finance or any government agency.</p></footer></main>${init.script ? `<script nonce="${nonce}">${init.script}</script>` : ''}</body></html>`,
    {
      status: init.status ?? 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': init.script || init.status ? 'no-store' : 'public, max-age=3600',
        'content-security-policy': `default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; ${nonce ? `script-src 'nonce-${nonce}'; ` : ''}base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
        'referrer-policy': 'no-referrer',
        'x-content-type-options': 'nosniff',
      },
    },
  )
}

export const iconFile = () =>
  new Response(iconSvg(512), {
    headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=604800' },
  })

export const homePage = (_env: Env) =>
  page(
    'Kete: roadtax, petrol and EV',
    `<h1>See what your vehicle costs to run.</h1>
<p>Petrol or electric, car or motorcycle. Fuel, charging, service, washes, tolls and roadtax in one place, made for Malaysia.</p>
<div class="card face"><h2>Coming to the App Store and Google Play</h2><p>Lihat kos sebenar kereta dan motor anda. Minyak, cas EV, servis, cuci, tol dan roadtax di satu tempat.</p></div>`,
  )

/** Hands an invite to the app. A phone without it stays here and is told what to do. */
export function joinPage(code: string): Response {
  if (!isInviteCode(code)) {
    return page(
      'Kete: link not found',
      '<h1>This link does not work.</h1><p>Ask for a new one. Invite links last a week.</p><p>Pautan ini tidak sah. Minta pautan baharu.</p><p>这个链接已失效，请对方再发一个。</p>',
      { status: 404 },
    )
  }
  const link = `kete://join/${code}`
  return page(
    'Join a garage on Kete',
    `<h1>You are invited to a garage.</h1><p>Open it in Kete to share the same vehicles, fills and reminders.</p>
<p>Anda dijemput berkongsi garaj. Buka dalam aplikasi Kete.</p><p>您受邀共用车库，请用 Kete 应用打开。</p><a class="btn" href="${link}">Open in Kete</a>
<div class="card"><p style="margin:0">No Kete yet? Install it first, then open this link again.</p></div>`,
    { script: `location.href=${JSON.stringify(link)}` },
  )
}

/**
 * The documents are pages of kete.my. Older builds of the app still ask for them here, and
 * are sent to the first language of the phone's.
 */
export function documentPage(name: string, languages: string | null): Response {
  const language = /^\s*(ms|zh)\b/i.exec(languages ?? '')?.[1]?.toLowerCase() ?? 'en'
  return new Response(null, {
    status: 302,
    headers: { location: `https://kete.my/${language}/${name}/`, 'cache-control': 'no-store' },
  })
}
