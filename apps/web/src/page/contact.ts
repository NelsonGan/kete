import { DISCORD_INVITE } from '@kete/shared'
import type { Copy } from '../copy/en.ts'
import { LIMITS } from '../message.ts'
import { type Language, NAMES, SUPPORT } from '../site.ts'
import { foot, head, linked, top } from './frame.ts'
import type { Assets } from './page.ts'
import { attribute, DISCORD } from './parts.ts'

const PATH = 'contact/'

/**
 * The contact form. The Worker emails what is sent to us and keeps no copy. The button
 * waits for the script; without one, the address beside it still works.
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
<form>
<label>${w.name}<input name="name" type="text" autocomplete="name" maxlength="${LIMITS.name}" required></label>
<label>${w.email}<input name="email" type="email" autocomplete="email" maxlength="${LIMITS.email}" pattern=".+@.+[.].+" title="name@example.com" required></label>
<label class="wide">${w.message}<textarea name="message" rows="7" maxlength="${LIMITS.message}" placeholder="${attribute(w.placeholder)}" required></textarea></label>
<label class="trap" aria-hidden="true">Company<input name="company" type="text" tabindex="-1" autocomplete="off"></label>
<div class="wide"><button type="submit" disabled>${w.send}</button><p class="told" role="status" data-sending="${attribute(w.sending)}" data-sent="${attribute(w.sent)}" data-failed="${attribute(linked(w.failed, mail))}"></p></div>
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
