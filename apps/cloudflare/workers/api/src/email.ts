import { BRAND, escapeHtml, FONT } from './brand.ts'

/**
 * The sign-in code email. Built for mail clients, as RiceCal's and Money2Time's
 * are: tables, every colour inline and again for dark mode, the code first and
 * in the subject, and no link, so a scanner that opens links spends nothing.
 *
 * All three languages in one short mail: the address is all we know about the reader.
 */
export function signInCodeEmail(
  code: string,
  minutes: number,
): { subject: string; text: string; html: string } {
  const subject = `${code} is your Kete code`
  const text = [
    `Your Kete sign-in code is ${code}. It works once, for ${minutes} minutes.`,
    `Kod log masuk Kete anda ialah ${code}. Sah sekali sahaja, selama ${minutes} minit.`,
    `您的 Kete 登录验证码是 ${code}。只能用一次，${minutes} 分钟内有效。`,
    '',
    'If you did not ask for this, ignore it. Nobody can sign in without the code.',
    'Jika anda tidak memintanya, abaikan sahaja e-mel ini.',
    '如果不是您要求的，请忽略这封电邮。',
  ].join('\n')
  const { night } = BRAND
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(subject)}</title>
<style>@media (prefers-color-scheme:dark){.k-bg{background:${night.canvas}!important}.k-card{background:${night.card}!important}.k-ink{color:${night.ink}!important}.k-ink2{color:${night.ink2}!important}}</style>
</head><body class="k-bg" style="margin:0;background:${BRAND.canvas}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="k-bg" style="background:${BRAND.canvas}"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="k-card" style="max-width:440px;background:${BRAND.card};border-radius:26px"><tr><td style="padding:32px 28px;font-family:${FONT}">
<p class="k-ink" style="margin:0 0 20px;font-size:22px;font-weight:700;letter-spacing:-.04em;color:${BRAND.ink}">kete</p>
<p class="k-ink2" style="margin:0;font-size:16px;line-height:1.45;color:${BRAND.ink2}">Your sign-in code<br>Kod log masuk anda<br>您的登录验证码</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:18px 0;margin:0"><div style="margin:16px 0;padding:18px 0;border-radius:18px;background:${BRAND.yellow};font-size:38px;font-weight:700;letter-spacing:.18em;color:${BRAND.ink};text-align:center">${escapeHtml(code)}</div></td></tr></table>
<p class="k-ink2" style="margin:0;font-size:14px;line-height:1.5;color:${BRAND.ink2}">Works once, for ${minutes} minutes. If you did not ask for it, ignore this email.<br><br>Sah sekali sahaja, selama ${minutes} minit. Jika anda tidak memintanya, abaikan e-mel ini.<br><br>只能用一次，${minutes} 分钟内有效。如果不是您要求的，请忽略这封电邮。</p>
</td></tr></table></td></tr></table></body></html>`
  return { subject, text, html }
}
