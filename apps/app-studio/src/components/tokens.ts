/**
 * Kete's palette, copied from `apps/mobile/src/theme/tokens.ts`. When a colour used
 * here changes there, change both in the same PR, so a screenshot and the frame
 * around it read as one thing.
 */
export const C = {
  canvas: '#EDEFF2',
  surface: '#FFFFFF',
  ink: '#15181D',
  body: '#565E68',
  line: '#CBD0D7',
  yellow: '#FFCB05',
  /** The dashboard faces an EV and a motorcycle carry in the app. */
  blue: '#1763E0',
  night: '#1B1F25',
  steel: '#CDD2D9',
  fuel: '#EBA900',
  toll: '#00875A',
  wash: '#1F7AF0',
  care: '#F0562B',
  cover: '#7A4FE0',
} as const;

export const R = { card: 44, full: 999 } as const;
