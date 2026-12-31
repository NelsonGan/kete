import type { Copy } from '../copy/en.ts'
import { type DocumentName, documents, filled } from '../legal/index.ts'
import { type Language, NAMES } from '../site.ts'
import { foot, head, top } from './frame.ts'
import type { Assets } from './page.ts'

/** One of the documents the stores ask for. Words only: its script just counts the visit. */
export function legalPage(
  language: Language,
  copy: Copy,
  assets: Assets,
  name: DocumentName,
  script: string,
): string {
  const path = `${name}/`
  const { changed, [name]: doc } = documents[language]
  return `<!doctype html>
<html lang="${NAMES[language].tag}">
<head>
${head(language, copy, assets, { title: `${doc.title} | Kete`, description: doc.description, path })}
<script type="module" src="${script}"></script>
</head>
<body>
<a class="skip" href="#main">${copy.skip}</a>
<div class="hero write-head" data-face="kuning">
${top(language, copy, assets, path)}
<div class="wrap"><h1>${doc.title}</h1><p class="lede">${changed}</p></div>
</div>
<main id="main" tabindex="-1" class="wrap legal">
${doc.sections.map(([title, html]) => `<section><h2>${title}</h2>${filled(html)}</section>`).join('\n')}
</main>
${foot(language, copy, path)}
</body>
</html>`
}
