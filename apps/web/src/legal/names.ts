/** The documents both stores ask for, each at `/<language>/<name>/`. */
export const DOCUMENTS = ['privacy', 'terms', 'delete-account'] as const
export type DocumentName = (typeof DOCUMENTS)[number]
