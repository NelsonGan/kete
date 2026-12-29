import { DISCORD_INVITE } from '@kete/shared'
import type { Copy } from '../copy/en.ts'
import { type Language, NAMES, SUPPORT } from '../site.ts'
import { foot, head, linked, top } from './frame.ts'
import type { Assets } from './page.ts'
import { attribute, DISCORD } from './parts.ts'

const PATH = 'contact/'

/**
 * The contact form. It fills in an email in the visitor's own mail app, as Money2Time's
 * and RiceCal's do, so the site receives and keeps nothing. The button waits for the
 * script; without one, the address beside it still works.
 */
export function contactPage(
  language: Language,
  copy: Copy,
  assets: Assets,
  script: string,
): string {
  const w = copy.write
  const mail = `mailto:${SUPPORT}`
  return `<!doctype html>
<html lang="${NAMES[language].tag}">
<head>
${head(language, copy, assets, { title: w.pageTitle, description: w.description, path: PATH })}
<script type="module" src="${script}"></script>
</head>
<body>
<a class="skip" href="#main">${copy.skip}</a>
<div class="hero write-head" data-face="kuning">
${top(language, copy, assets, PATH)}
<div class="wrap"><h1>${w.title}</h1><p class="lede">${w.lede}</p></div>
</div>
<main id="main" tabindex="-1" class="wrap write">
<form data-to="${SUPPORT}" data-subject="Kete">
<label>${w.name}<input name="name" type="text" autocomplete="name" maxlength="80" required></label>
<label>${w.email}<input name="email" type="email" autocomplete="email" maxlength="160" required></label>
<label class="wide">${w.message}<textarea name="message" rows="7" maxlength="3000" placeholder="${attribute(w.placeholder)}" required></textarea></label>
<div class="wide"><button type="submit" disabled>${w.send}</button><p class="source">${w.note}</p><p class="opened" role="status" data-opened="${attribute(linked(w.opened, mail))}"></p></div>
</form>
<aside>
<h2>${w.mail}</h2><p><a href="${mail}">${SUPPORT}</a></p>
<h2>${w.chat}</h2><p>${w.chatBody}</p><a class="discord" href="${DISCORD_INVITE}" rel="noopener">${DISCORD}${copy.contact.discord}</a>
</aside>
</main>
${foot(language, copy, PATH)}
</body>
</html>`
}
