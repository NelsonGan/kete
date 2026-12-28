import { BRAND, FONT, iconSvg } from './brand.ts'
import type { Env } from './env.ts'
import { isInviteCode } from './garages.ts'

/**
 * The few pages Kete serves itself until kete.my exists: what it is, an invite's
 * landing page, and the two documents both stores ask for. Self-contained HTML,
 * no script except the invite's one redirect, no cookies, nothing loaded from
 * anywhere else.
 */
const { night } = BRAND
const SUPPORT = 'https://github.com/NelsonGan/kete/issues'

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
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="icon" href="/icon.svg" type="image/svg+xml"><style>${CSS}</style></head><body><main>${iconSvg(56)}${body}<footer><a href="/">Kete</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="${SUPPORT}">Help</a><p style="margin-top:16px">Kete is an independent app. It is not affiliated with or endorsed by JPJ, the Ministry of Finance or any government agency.</p></footer></main>${init.script ? `<script nonce="${nonce}">${init.script}</script>` : ''}</body></html>`,
    {
      status: init.status ?? 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': init.script || init.status ? 'no-store' : 'public, max-age=3600',
        'content-security-policy': `default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; ${nonce ? `script-src 'nonce-${nonce}'; ` : ''}base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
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
    `<h1>Know what your ride really costs.</h1>
<p>Petrol or electric, car or motorcycle. Fuel, charging, service, washes, tolls and roadtax in one place, made for Malaysia.</p>
<div class="card face"><h2>Coming to the App Store and Google Play</h2><p>Tahu kos sebenar kereta dan motor anda. Minyak, cas EV, servis, cuci, tol dan roadtax di satu tempat.</p></div>`,
  )

/** Hands an invite to the app. A phone without it stays here and is told what to do. */
export function joinPage(code: string): Response {
  if (!isInviteCode(code)) {
    return page(
      'Kete: link not found',
      '<h1>This link does not work.</h1><p>Ask for a new one. Invite links last a week.</p><p>Pautan ini tidak sah. Minta pautan baharu.</p>',
      { status: 404 },
    )
  }
  const link = `kete://join/${code}`
  return page(
    'Join a garage on Kete',
    `<h1>You are invited to a garage.</h1><p>Open it in Kete to share the same vehicles, fills and reminders.</p>
<p>Anda dijemput berkongsi garaj. Buka dalam aplikasi Kete.</p><a class="btn" href="${link}">Open in Kete</a>
<div class="card"><p style="margin:0">No Kete yet? Install it first, then open this link again.</p></div>`,
    { script: `location.href=${JSON.stringify(link)}` },
  )
}

export const privacyPage = () =>
  page(
    'Kete: privacy',
    `<h1>Privacy</h1><p>Last changed 28 December 2026. <a href="#ms">Bahasa Malaysia</a></p>
<div class="card">
<h2>What Kete keeps</h2>
<ul><li><b>Your sign-in:</b> your email address and name, from Apple, Google or the code we email you.</li>
<li><b>What you log:</b> vehicles, number plates, fills, charges, service, tolls, washes, trips, and the names you give to drivers.</li>
<li><b>What you attach:</b> photos of receipts and papers such as road tax or a licence.</li>
<li><b>Whether you have Kete Pro.</b> Apple or Google takes the payment. We never see your card.</li></ul>
<h2>Your location</h2>
<p>Used only while the app is open, and only if you allow it. To find stations, chargers and the weather, your phone sends the square it is in, about 5 km across, never the exact spot. If you save a fill at a station, the station is saved with it.</p>
<h2>Photos you scan</h2>
<p>When you scan a pump, an odometer or a receipt, the photo is sent to our server and read by an AI model run by Cloudflare, or by Anthropic through OpenRouter. We do not keep the photo unless you attach it to what you save. A photo you take off or delete is erased within six weeks.</p>
<h2>Who else sees it</h2>
<p>People you invite to your garage see everything in it. Our providers handle data for us: Cloudflare (servers and storage), RevenueCat (subscriptions), and PostHog (how the app is used, and crashes) once it is switched on. We do not sell data and there are no advertising trackers.</p>
<h2>Keeping and deleting</h2>
<p>Your data stays until you delete it. Deleting your account in Settings erases your garage, files and sign-in straight away and cannot be undone. Under the Personal Data Protection Act 2010 you may also ask to see or correct what we hold.</p>
<h2>Questions</h2><p>Write to us at <a href="${SUPPORT}">Help</a>.</p></div>
<div class="card" id="ms" lang="ms">
<h2>Apa yang Kete simpan</h2>
<ul><li><b>Log masuk anda:</b> alamat e-mel dan nama, daripada Apple, Google atau kod yang kami e-mel.</li>
<li><b>Apa yang anda rekod:</b> kenderaan, nombor plat, isian minyak, cas, servis, tol, cuci, perjalanan dan nama pemandu.</li>
<li><b>Apa yang anda lampirkan:</b> gambar resit dan dokumen seperti cukai jalan atau lesen.</li>
<li><b>Sama ada anda melanggan Kete Pro.</b> Bayaran dibuat kepada Apple atau Google. Kami tidak melihat kad anda.</li></ul>
<h2>Lokasi anda</h2><p>Digunakan hanya semasa aplikasi dibuka dan jika anda benarkan. Telefon anda menghantar petak kira-kira 5 km, bukan lokasi tepat, untuk mencari stesen, pengecas dan cuaca.</p>
<h2>Gambar yang diimbas</h2><p>Gambar pam, odometer atau resit dihantar ke pelayan kami dan dibaca oleh model AI Cloudflare, atau Anthropic melalui OpenRouter. Kami tidak menyimpannya melainkan anda melampirkannya. Gambar yang anda buang atau padam akan dihapuskan dalam masa enam minggu.</p>
<h2>Siapa lagi yang melihatnya</h2><p>Orang yang anda jemput ke garaj anda melihat semua isinya. Pembekal kami ialah Cloudflare, RevenueCat dan PostHog. Kami tidak menjual data dan tiada penjejak iklan.</p>
<h2>Simpan dan padam</h2><p>Data anda kekal sehingga anda memadamnya. Memadam akaun di Tetapan akan memadam garaj, fail dan log masuk serta-merta. Di bawah Akta Perlindungan Data Peribadi 2010, anda boleh meminta untuk melihat atau membetulkan data anda.</p></div>`,
  )

export const termsPage = () =>
  page(
    'Kete: terms',
    `<h1>Terms</h1><p>Last changed 28 December 2026.</p><div class="card">
<h2>Using Kete</h2><p>Kete helps you keep track of your vehicles. Use it lawfully, log only what you are allowed to, and do not use it while driving.</p>
<h2>Estimates</h2><p>Fuel use, range, quotas, road tax, insurance, loans, tolls and reminders are estimates from what you enter and from published rates, which change. Check the official source before you rely on one. Kete is not financial, legal or mechanical advice, and it is not a government service.</p>
<h2>Kete Pro</h2><p>Pro is an optional subscription bought through the App Store or Google Play. It renews until you cancel it there, at least 24 hours before the period ends. Refunds are handled by the store you bought from. If Pro ends, everything you logged stays and can still be used.</p>
<h2>Your content</h2><p>What you log is yours. You let us store and process it only to run Kete for you.</p>
<h2>Our responsibility</h2><p>Kete is provided as it is. As far as Malaysian law allows, we are not liable for losses from relying on it, such as a missed renewal. Nothing here limits rights you cannot give up under the Consumer Protection Act 1999.</p>
<h2>Changes</h2><p>If these terms change in a way that matters, the app will say so. The laws of Malaysia apply.</p></div>`,
  )
