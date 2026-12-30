import { BRAND, escapeHtml, FONT } from './brand.ts'

const WORDS = {
  en: {
    subject: (code: string) => `${code} is your Kete code`,
    title: 'Your sign-in code',
    text: (code: string, minutes: number) =>
      `Your Kete sign-in code is ${code}. It works once, for ${minutes} minutes.`,
    lasts: (minutes: number) => `It works once, for ${minutes} minutes.`,
    ignore: 'If you did not ask for this, ignore it. Nobody can sign in without the code.',
  },
  ms: {
    subject: (code: string) => `${code} ialah kod Kete anda`,
    title: 'Kod log masuk anda',
    text: (code: string, minutes: number) =>
      `Kod log masuk Kete anda ialah ${code}. Boleh digunakan sekali sahaja, dalam masa ${minutes} minit.`,
    lasts: (minutes: number) => `Boleh digunakan sekali sahaja, dalam masa ${minutes} minit.`,
    ignore:
      'Jika anda tidak memintanya, abaikan e-mel ini. Tiada sesiapa boleh log masuk tanpa kod ini.',
  },
  zh: {
    subject: (code: string) => `${code} 是您的 Kete 验证码`,
    title: '您的登录验证码',
    text: (code: string, minutes: number) =>
      `您的 Kete 登录验证码是 ${code}。只能用一次，${minutes} 分钟内有效。`,
    lasts: (minutes: number) => `只能用一次，${minutes} 分钟内有效。`,
    ignore: '如果不是您要求的，请忽略这封电邮。没有验证码，谁也无法登录。',
  },
} as const
export type Language = keyof typeof WORDS
export const isLanguage = (value: unknown): value is Language =>
  typeof value === 'string' && Object.hasOwn(WORDS, value)

/** Mail clients show neither SVG nor inlined pictures, so this one is on the website. */
const ICON = 'https://kete.my/apple-touch-icon.png'

/**
 * The sign-in code email. Built for mail clients, as RiceCal's and Money2Time's
 * are: tables, every colour inline and again for dark mode, the code first and
 * in the subject, and no link, so a scanner that opens links spends nothing.
 */
export function signInCodeEmail(
  code: string,
  minutes: number,
  language: Language,
): { subject: string; text: string; html: string } {
  const words = WORDS[language]
  const subject = words.subject(code)
  const text = [words.text(code, minutes), '', words.ignore].join('\n')
  const { night } = BRAND
  const html = `<!doctype html>
<html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(subject)}</title>
<style>@media (prefers-color-scheme:dark){.k-bg{background:${night.canvas}!important}.k-card{background:${night.card}!important}.k-ink{color:${night.ink}!important}.k-ink2{color:${night.ink2}!important}}</style>
</head><body class="k-bg" style="margin:0;background:${BRAND.canvas}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="k-bg" style="background:${BRAND.canvas}"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="k-card" style="max-width:440px;background:${BRAND.card};border-radius:26px"><tr><td style="padding:32px 28px;font-family:${FONT}">
<img src="${ICON}" width="56" height="56" alt="Kete" style="display:block;width:56px;height:56px;border:0;border-radius:13px;font-size:18px;font-weight:700;color:${BRAND.ink}">
<p class="k-ink" style="margin:20px 0 0;font-size:20px;line-height:1.35;font-weight:700;color:${BRAND.ink}">${words.title}</p>
<div style="margin:20px 0;padding:18px 0;border-radius:18px;background:${BRAND.yellow};font-size:38px;line-height:1.2;font-weight:700;letter-spacing:.18em;color:${BRAND.ink};text-align:center">${escapeHtml(code)}</div>
<p class="k-ink2" style="margin:0;font-size:15px;line-height:1.5;color:${BRAND.ink2}">${words.lasts(minutes)}</p>
<p class="k-ink2" style="margin:10px 0 0;font-size:15px;line-height:1.5;color:${BRAND.ink2}">${words.ignore}</p>
</td></tr></table></td></tr></table></body></html>`
  return { subject, text, html }
}
