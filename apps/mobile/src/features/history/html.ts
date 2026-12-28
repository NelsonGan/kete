const safe = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export interface HistoryPaper {
  plate: string
  vehicle: string
  /** Label and value pairs for the top of the page: odometer, first record, date. */
  facts: [string, string][]
  services: { date: string; km: string; what: string; where: string | null }[]
  heads: { date: string; km: string; what: string; where: string }
  foot: string
}

const CSS = `@page{size:A4;margin:18mm 16mm}
*{box-sizing:border-box}
body{margin:0;font:11.5pt/1.45 -apple-system,Roboto,"Helvetica Neue",Arial,sans-serif;color:#15181d}
header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #15181d;padding-bottom:12pt}
.plate{display:inline-block;border:2.5px solid #15181d;color:#15181d;font-weight:700;font-size:20pt;letter-spacing:.5pt;padding:4pt 12pt;border-radius:6pt}
h1{font-size:17pt;margin:10pt 0 0}
dl{margin:0;text-align:right}
dt{color:#565e68;font-size:9.5pt}
dd{margin:0 0 5pt;font-weight:600}
table{width:100%;border-collapse:collapse;margin-top:14pt}
th{text-align:left;font-size:9.5pt;color:#565e68;font-weight:600;padding:0 8pt 6pt 0}
td{border-top:1px solid #d3d9e0;padding:8pt 8pt 8pt 0;vertical-align:top}
tr{page-break-inside:avoid}
.n{white-space:nowrap}
.r{text-align:right;padding-right:16pt}
.r:last-child{padding-right:0}
span{color:#565e68}
.sum td{border-top:2px solid #15181d;font-weight:700}
.sign{display:flex;gap:40pt;margin-top:60pt;page-break-inside:avoid}
.sign div{flex:1;border-top:1px solid #15181d;padding-top:5pt;color:#565e68;font-size:9.5pt}
footer{margin-top:18pt;color:#565e68;font-size:9.5pt}
`

const page = (plate: string, title: string, facts: [string, string][], body: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
<header><div><div class="plate">${safe(plate)}</div><h1>${safe(title)}</h1></div>
<dl>${facts.map(([k, v]) => `<dt>${safe(k)}</dt><dd>${safe(v)}</dd>`).join('')}</dl></header>
${body}
</body></html>`

/**
 * The service history as a page for a buyer. Plain HTML that the phone itself
 * turns into a PDF, so nothing about the vehicle goes to a server for it.
 */
export function historyHtml(paper: HistoryPaper): string {
  const rows = paper.services
    .map(
      (s) =>
        `<tr><td class="n">${safe(s.date)}</td><td class="n r">${safe(s.km)}</td><td><b>${safe(s.what)}</b>${
          s.where ? `<br><span>${safe(s.where)}</span>` : ''
        }</td></tr>`,
    )
    .join('')
  const { heads } = paper
  return page(
    paper.plate,
    paper.vehicle,
    paper.facts,
    `<table><thead><tr><th>${safe(heads.date)}</th><th class="r">${safe(heads.km)}</th><th>${safe(heads.what)}</th></tr></thead><tbody>${rows}</tbody></table>
<footer>${safe(paper.foot)}</footer>`,
  )
}

export interface ClaimPaper {
  plate: string
  title: string
  facts: [string, string][]
  /** Date, trip, then the columns of figures. */
  heads: string[]
  rows: { cells: string[]; under: string | null }[]
  total: [string, string]
  /** Who signs under the line at the bottom. */
  sign: string[]
}

/** A month of work trips, the way an accounts department expects to be handed it. */
export function claimHtml(paper: ClaimPaper): string {
  const cell = (i: number) => (i === 0 ? ' class="n"' : i > 1 ? ' class="n r"' : '')
  const rows = paper.rows
    .map(
      ({ cells, under }) =>
        `<tr>${cells
          .map(
            (text, i) =>
              `<td${cell(i)}>${safe(text)}${i === 1 && under ? `<br><span>${safe(under)}</span>` : ''}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('')
  return page(
    paper.plate,
    paper.title,
    paper.facts,
    `<table><thead><tr>${paper.heads.map((h, i) => `<th${cell(i)}>${safe(h)}</th>`).join('')}</tr></thead><tbody>${rows}
<tr class="sum"><td colspan="${paper.heads.length - 1}">${safe(paper.total[0])}</td><td class="n r">${safe(paper.total[1])}</td></tr></tbody></table>
<div class="sign">${paper.sign.map((who) => `<div>${safe(who)}</div>`).join('')}</div>`,
  )
}
