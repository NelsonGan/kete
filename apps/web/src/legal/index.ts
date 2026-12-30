import { COMPANY, type Language, SUPPORT } from '../site.ts'
import { en } from './en.ts'
import { ms } from './ms.ts'
import { zh } from './zh.ts'

/** The documents both stores ask for, each at `/<language>/<name>/`. */
export const DOCUMENTS = ['privacy', 'terms', 'delete-account'] as const
export type DocumentName = (typeof DOCUMENTS)[number]

export interface LegalDocument {
  title: string
  description: string
  /** A heading and the HTML under it. `{company}` and `{mail}` are filled in. */
  sections: [heading: string, html: string][]
}
export type Documents = Record<DocumentName, LegalDocument> & {
  /** Move this date with every change to a document, in all three languages. */
  changed: string
}

export const documents: Record<Language, Documents> = { en, ms, zh }

export const filled = (html: string): string =>
  html
    .replaceAll('{company}', COMPANY)
    .replaceAll('{mail}', `<a href="mailto:${SUPPORT}">${SUPPORT}</a>`)
