import { SUPPORT_EMAIL } from '@kete/shared'
import { BRAND, FONT, iconSvg } from './brand.ts'
import type { Env } from './env.ts'
import { isInviteCode } from './garages.ts'

/**
 * The few pages the API serves itself: what Kete is, an invite's landing page, and
 * the documents both stores ask for, with a way to delete an account without the app. Self-contained HTML,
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
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="icon" href="/icon.svg" type="image/svg+xml"><style>${CSS}</style></head><body><main>${iconSvg(56)}${body}<footer><a href="/">Kete</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/delete-account">Delete account</a><a href="${SUPPORT}">Help</a><p style="margin-top:16px">Kete is an independent app. It is not affiliated with or endorsed by JPJ, the Ministry of Finance or any government agency.</p></footer></main>${init.script ? `<script nonce="${nonce}">${init.script}</script>` : ''}</body></html>`,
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

export const privacyPage = () =>
  page(
    'Kete: privacy policy',
    `<h1>Privacy policy</h1><p>Last changed 30 December 2026. <a href="#ms">Bahasa Malaysia</a>, <a href="#zh">中文</a></p>
<div class="card">
<h2>What Kete keeps</h2>
<ul><li><b>Your sign-in:</b> your email address and name, from Apple, Google or the code we email you.</li>
<li><b>What you log:</b> vehicles, number plates, fills, charges, service, tolls, washes, trips, and the names you give to drivers.</li>
<li><b>What you attach:</b> photos of receipts, and photos or PDFs of papers such as road tax or a licence.</li>
<li><b>Whether you have Kete Pro.</b> Apple or Google takes the payment. We never see your card.</li>
<li><b>What you write to us:</b> the name, email address and message you send with the contact form, which reach us as an email.</li></ul>
<h2>Your location</h2>
<p>Used only while the app is open, and only if you allow it. To find stations, chargers and the weather, your phone sends the square it is in, about 5 km across, never the exact spot. If you save a fill at a station, the station is saved with it.</p>
<h2>Photos you scan</h2>
<p>When you scan a pump, an odometer or a receipt, the photo is sent to our server and read by an AI model run by Cloudflare, or by Anthropic through OpenRouter. We do not keep the photo unless you attach it to what you save. A photo you take off or delete is erased within six weeks.</p>
<h2>Your voice</h2>
<p>When you say a fill instead of typing it, your phone's own speech recognition turns it into words. Apple or Google may process the sound to do that. It never reaches us.</p>
<h2>Who else sees it</h2>
<p>People you invite to your garage see everything in it. Our providers handle data for us: Cloudflare (servers and storage), RevenueCat (subscriptions), and PostHog (how the app is used, and crashes, under your account number and a number for the phone, with no plates, places or amounts). We do not sell data and there are no advertising trackers. Everything is sent encrypted, and your files can only be opened by people in your garage.</p>
<h2>Keeping and deleting</h2>
<p>Your data stays until you delete it. Emails you sent us stay in our inbox until you ask us to delete them. Deleting your account in Settings removes your garage and sign-in straight away. If you <a href="/delete-account">ask by email</a>, we do it within 30 days. Its files go within two days after that. It cannot be undone. What you logged in somebody else's garage, and your name as a driver there, stay with them. Changes another phone had not sent yet stay on that phone until Kete is removed from it. PostHog and RevenueCat keep usage and purchase records under an account number, without your name or email. Under the Personal Data Protection Act 2010 you may also ask to see or correct what we hold.</p>
<h2>Questions</h2><p>Write to <a href="${SUPPORT}">support@kete.my</a>.</p></div>
<div class="card" id="ms" lang="ms">
<h2>Apa yang Kete simpan</h2>
<ul><li><b>Log masuk anda:</b> alamat e-mel dan nama, daripada Apple, Google atau kod yang kami e-mel.</li>
<li><b>Apa yang anda rekod:</b> kenderaan, nombor plat, isi minyak, cas, servis, tol, cuci, perjalanan dan nama pemandu.</li>
<li><b>Apa yang anda lampirkan:</b> foto resit, dan foto atau PDF dokumen seperti cukai jalan atau lesen.</li>
<li><b>Sama ada anda melanggan Kete Pro.</b> Bayaran dibuat kepada Apple atau Google. Kami tidak melihat kad anda.</li>
<li><b>Apa yang anda tulis kepada kami:</b> nama, alamat e-mel dan mesej yang anda hantar melalui borang hubungi kami, yang sampai kepada kami sebagai e-mel.</li></ul>
<h2>Lokasi anda</h2><p>Digunakan hanya semasa aplikasi dibuka dan jika anda benarkan. Telefon anda menghantar petak kira-kira 5 km, bukan lokasi tepat, untuk mencari stesen, pengecas dan cuaca. Jika anda menyimpan log isi minyak di sesebuah stesen, stesen itu turut disimpan bersamanya.</p>
<h2>Foto yang diimbas</h2><p>Apabila anda mengimbas, foto pam, odometer atau resit dihantar ke pelayan kami dan dibaca oleh model AI Cloudflare, atau Anthropic melalui OpenRouter. Kami tidak menyimpannya melainkan anda melampirkannya. Foto yang anda buang atau padam akan dihapuskan dalam masa enam minggu.</p>
<h2>Suara anda</h2><p>Apabila anda menyebut log tanpa menaip, pengecaman pertuturan telefon anda menukarnya kepada perkataan. Apple atau Google mungkin memproses bunyi itu. Ia tidak sampai kepada kami.</p>
<h2>Siapa lagi yang melihatnya</h2><p>Orang yang anda jemput ke garaj anda melihat semua isinya. Pembekal kami ialah Cloudflare (pelayan dan simpanan), RevenueCat (langganan) dan PostHog (cara aplikasi digunakan dan laporan ranap, di bawah nombor akaun dan nombor untuk telefon itu, tanpa nombor plat, tempat atau jumlah). Kami tidak menjual data dan tiada penjejak iklan. Semuanya dihantar dengan penyulitan, dan fail anda hanya boleh dibuka oleh orang dalam garaj anda.</p>
<h2>Simpan dan padam</h2><p>Data anda kekal sehingga anda memadamnya. E-mel yang anda hantar kekal dalam peti masuk kami sehingga anda meminta kami memadamnya. Memadam akaun di Tetapan akan memadam garaj dan log masuk serta-merta. Jika anda <a href="/delete-account#ms">meminta melalui e-mel</a>, kami melakukannya dalam masa 30 hari. Fail dipadam dalam masa dua hari selepas itu. Ia tidak boleh dibatalkan. Apa yang anda rekod dalam garaj orang lain, dan nama anda sebagai pemandu di situ, kekal dengan mereka. Perubahan yang belum dihantar oleh telefon lain kekal pada telefon itu sehingga Kete dibuang daripadanya. PostHog dan RevenueCat menyimpan rekod penggunaan dan pembelian di bawah nombor akaun, tanpa nama atau e-mel anda. Di bawah Akta Perlindungan Data Peribadi 2010, anda boleh meminta untuk melihat atau membetulkan data anda.</p>
<h2>Soalan</h2><p>Tulis kepada <a href="${SUPPORT}">support@kete.my</a>.</p></div>
<div class="card" id="zh" lang="zh-Hans">
<h2>Kete 保存什么</h2>
<ul><li><b>您的登录资料：</b>电邮地址和名字，来自 Apple、Google 或我们电邮给您的验证码。</li>
<li><b>您记录的内容：</b>车辆、车牌、打油、充电、保养、过路费、洗车、行程和司机的名字。</li>
<li><b>您附上的内容：</b>收据的照片，以及路税、驾照等文件的照片或 PDF。</li>
<li><b>您有没有订阅 Kete Pro。</b>付款由 Apple 或 Google 处理，我们看不到您的卡。</li>
<li><b>您写给我们的内容：</b>您用联系表格发送的名字、电邮地址和内容，会以电邮送到我们手上。</li></ul>
<h2>您的位置</h2><p>只在应用打开时使用，而且要您允许。查找油站、充电站和天气时，手机只发送所在的约 5 公里方格，不是确切位置。如果您在某个油站保存打油记录，那个油站也会一起保存。</p>
<h2>您扫描的照片</h2><p>您扫描油泵、里程表或收据时，照片会发送到我们的服务器，由 Cloudflare 的 AI 模型，或经 OpenRouter 由 Anthropic 的模型读取。除非您把照片附在记录里，否则我们不会保存。您移除或删除的照片会在六个星期内清除。</p>
<h2>您的声音</h2><p>用说的来记录时，由手机自带的语音识别转成文字，Apple 或 Google 可能会处理这段声音。声音不会传给我们。</p>
<h2>还有谁能看到</h2><p>您邀请进车库的人能看到里面的一切。替我们处理资料的公司有 Cloudflare（服务器和储存）、RevenueCat（订阅）和 PostHog（应用的使用情况和故障，以账号编号和手机编号记录，不含车牌、地点或金额）。我们不出售资料，也没有广告追踪。所有内容都加密传送，您的文件只有车库里的人能打开。</p>
<h2>保存和删除</h2><p>资料会一直保存，直到您删除。您发给我们的电邮会留在我们的邮箱里，直到您要求我们删除。在设置里删除账号，会立即清除您的车库和登录资料。如果<a href="/delete-account#zh">用电邮要求</a>，我们会在 30 天内处理。文件在之后两天内清除，无法恢复。您在别人车库里的记录，以及您在那里的司机名字，会留给他们。其他手机上还没发送的更改会留在那部手机上，直到移除 Kete。PostHog 和 RevenueCat 会以账号编号保留使用和购买记录，不含您的名字或电邮。根据 2010 年个人资料保护法令，您也可以要求查看或更正我们保存的资料。</p>
<h2>有疑问</h2><p>请写信到 <a href="${SUPPORT}">support@kete.my</a>。</p></div>`,
  )

export const termsPage = () =>
  page(
    'Kete: terms of use',
    `<h1>Terms of use</h1><p>Last changed 29 December 2026.</p><div class="card">
<h2>Using Kete</h2><p>Kete helps you keep track of your vehicles. Use it lawfully, log only what you are allowed to, and do not use it while driving.</p>
<h2>Estimates</h2><p>Fuel use, range, quotas, road tax, insurance, loans, tolls and reminders are estimates from what you enter and from published rates, which change. Check the official source before you rely on one. Kete is not financial, legal or mechanical advice, and it is not a government service.</p>
<h2>Kete Pro</h2><p>Pro is optional, by the month, by the year or as one payment that does not renew. The app shows the price before you buy, and the App Store or Google Play charges your store account when you confirm. A monthly or yearly plan renews until you cancel it in your store account, at least 24 hours before the period ends. Deleting the app or your Kete account does not cancel it. Refunds are handled by the store you bought from. If Pro ends, everything you logged stays and can still be used.</p>
<h2>Your content</h2><p>What you log is yours. You let us store and process it only to run Kete for you.</p>
<h2>Our responsibility</h2><p>Kete is provided as it is. As far as Malaysian law allows, we are not liable for losses from relying on it, such as a missed renewal. Nothing here limits rights you cannot give up under the Consumer Protection Act 1999.</p>
<h2>If you use an iPhone or iPad</h2><p>Apple's <a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/">standard licence agreement</a> also applies to the app.</p>
<h2>Changes</h2><p>If these terms change in a way that matters, the app will say so. The laws of Malaysia apply.</p></div>`,
  )

/**
 * Google Play asks for a way to delete an account without the app. An email from the
 * address on the account is the proof of whose it is.
 */
export function deletePage(): Response {
  const mail = (subject: string) => `${SUPPORT}?subject=${encodeURIComponent(subject)}`
  return page(
    'Kete: delete your account',
    `<h1>Delete your Kete account</h1><p><a href="#ms">Bahasa Malaysia</a>, <a href="#zh">中文</a></p>
<div class="card">
<h2>In the app</h2><p>Open <b>Settings</b>, then <b>Account</b>, then <b>Delete my account</b>. It happens straight away.</p>
<h2>Without the app</h2><p>Write to us from the email address you sign in with. We delete the account within 30 days and tell you when it is done. If you hid your address when you signed in with Apple, write from any address and tell us the hidden one. It is in your iPhone's Settings, under your name, Sign in with Apple. We write to it to check that it is yours.</p>
<a class="btn" href="${mail('Delete my Kete account')}">Email ${SUPPORT_EMAIL}</a>
<h2>What is deleted</h2><p>Your sign-in, your garage and everything in it: vehicles, logs, photos and papers. People you share it with lose it too. It cannot be undone.</p>
<h2>What stays</h2><p>What you logged in somebody else's garage, and your name as a driver there. Changes another phone had not sent yet, until Kete is removed from it. Usage and purchase records under an account number, without your name or email.</p>
<h2>If you pay for Kete Pro</h2><p>Cancel it in the App Store or Google Play first. Deleting the account does not stop the store charging you.</p></div>
<div class="card" id="ms" lang="ms">
<h2>Dalam aplikasi</h2><p>Buka <b>Tetapan</b>, kemudian <b>Akaun</b>, kemudian <b>Padam akaun saya</b>. Akaun dipadam serta-merta.</p>
<h2>Tanpa aplikasi</h2><p>Tulis kepada kami daripada alamat e-mel yang anda guna untuk log masuk. Kami memadam akaun dalam masa 30 hari dan memberitahu anda apabila selesai. Jika anda menyembunyikan alamat semasa log masuk dengan Apple, tulis daripada mana-mana alamat dan beritahu kami alamat yang tersembunyi itu. Ia ada dalam Tetapan iPhone, di bawah nama anda, Log Masuk dengan Apple. Kami akan menulis ke alamat itu untuk mengesahkan ia milik anda.</p>
<a class="btn" href="${mail('Padam akaun Kete saya')}">E-mel ${SUPPORT_EMAIL}</a>
<h2>Apa yang dipadam</h2><p>Log masuk anda, garaj anda dan semua isinya: kenderaan, log, foto dan dokumen. Orang yang berkongsi garaj itu turut kehilangannya. Ia tidak boleh dibatalkan.</p>
<h2>Apa yang kekal</h2><p>Apa yang anda rekod dalam garaj orang lain, dan nama anda sebagai pemandu di situ. Perubahan yang belum dihantar oleh telefon lain, sehingga Kete dibuang daripadanya. Rekod penggunaan dan pembelian di bawah nombor akaun, tanpa nama atau e-mel anda.</p>
<h2>Jika anda membayar untuk Kete Pro</h2><p>Batalkan dahulu di App Store atau Google Play. Memadam akaun tidak menghentikan caj daripada kedai aplikasi.</p></div>
<div class="card" id="zh" lang="zh-Hans">
<h2>在应用里</h2><p>打开<b>设置</b>，选<b>账号</b>，再选<b>删除我的账号</b>，会立即删除。</p>
<h2>不用应用</h2><p>请用您登录的电邮地址写信给我们。我们会在 30 天内删除账号，完成后通知您。如果您用 Apple 登录时隐藏了电邮，请用任何地址写信，并告诉我们那个隐藏的地址。它在 iPhone 的设置里，点您的名字，再选“通过 Apple 登录”。我们会写信到那个地址，确认是您的。</p>
<a class="btn" href="${mail('删除我的 Kete 账号')}">电邮 ${SUPPORT_EMAIL}</a>
<h2>会删除什么</h2><p>您的登录资料、车库和里面的一切：车辆、记录、照片和文件。共用车库的人也会失去这些内容，无法恢复。</p>
<h2>会保留什么</h2><p>您在别人车库里的记录，以及您在那里的司机名字。其他手机上还没发送的更改，会留到那部手机移除 Kete 为止。以账号编号保存的使用和购买记录，不含您的名字或电邮。</p>
<h2>如果您付费使用 Kete Pro</h2><p>请先在 App Store 或 Google Play 取消。删除账号不会停止商店扣款。</p></div>`,
  )
}
