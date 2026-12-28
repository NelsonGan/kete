/**
 * Colours are CSS variables, set for light and dark by ThemeProvider from
 * src/theme/tokens.ts. So `bg-card` is right in both without a `dark:` anywhere.
 * src/theme/__tests__/tokens.test.ts fails when the two lists disagree.
 */
const roles = [
  'canvas',
  'card',
  'inset',
  'fill',
  'raised',
  'ink',
  'ink2',
  'ink3',
  'ink4',
  'line',
  'cta',
  'on-cta',
  'tick',
  'tick-off',
  'yellow',
  'yellow-tint',
  'yellow-text',
  'ok',
  'ok-tint',
  'bad',
  'bad-tint',
  'on-bad',
  'info',
  'info-tint',
  'fuel',
  'toll',
  'wash',
  'care',
  'cover',
  'other',
  'paper',
  'paper-ink',
  'paper-ink2',
]

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: Object.fromEntries(roles.map((role) => [role, `var(--${role})`])),
      // "The closer a thing is to metal, the smaller its corner."
      borderRadius: {
        panel: '44px',
        sheet: '36px',
        card: '26px',
        inner: '18px',
        tile: '15px',
        plate: '7px',
      },
      spacing: { gutter: '20px' },
    },
  },
  plugins: [],
}
