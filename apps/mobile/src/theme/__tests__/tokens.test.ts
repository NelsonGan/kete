import { colors } from '../tokens'

const tailwind = require('../../../tailwind.config.js') as {
  theme: { extend: { colors: Record<string, string> } }
}

test('Tailwind knows every colour the theme has, and no others', () => {
  expect(Object.keys(tailwind.theme.extend.colors).sort()).toEqual(Object.keys(colors.light).sort())
  expect(Object.keys(colors.dark).sort()).toEqual(Object.keys(colors.light).sort())
})
