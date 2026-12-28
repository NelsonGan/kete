import type { Face } from '@kete/shared'
import { vars } from 'nativewind'
import { createContext, type ReactNode, use, useLayoutEffect, useMemo, useState } from 'react'
import { Appearance, useColorScheme, View } from 'react-native'
import { createMMKV } from 'react-native-mmkv'
import { colors, type FacePalette, facePalette, type Role, type Scheme } from './tokens'

/** What the driver chose. `system` follows the phone and is the default. */
export type ThemeChoice = Scheme | 'system'

const storage = createMMKV({ id: 'kete-theme' })
const CHOICES: readonly string[] = ['light', 'dark', 'system']

function storedChoice(): ThemeChoice {
  const value = storage.getString('choice')
  return value && CHOICES.includes(value) ? (value as ThemeChoice) : 'system'
}

interface Theme {
  scheme: Scheme
  choice: ThemeChoice
  setChoice: (choice: ThemeChoice) => void
  color: Record<Role, string>
  face: (face: Face) => FacePalette
}

const ThemeContext = createContext<Theme | null>(null)

const variables: Record<Scheme, ReturnType<typeof vars>> = {
  light: vars(Object.fromEntries(Object.entries(colors.light).map(([k, v]) => [`--${k}`, v]))),
  dark: vars(Object.fromEntries(Object.entries(colors.dark).map(([k, v]) => [`--${k}`, v]))),
}

/**
 * Owns the colour scheme and publishes its palette as CSS variables, which follow
 * the React tree and so reach into modals too.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme()
  const [choice, setChoice] = useState(storedChoice)
  const scheme: Scheme = choice === 'system' ? (system === 'dark' ? 'dark' : 'light') : choice

  // What the phone draws itself follows too: glass, alerts, the share sheet.
  useLayoutEffect(() => {
    Appearance.setColorScheme(choice === 'system' ? 'unspecified' : choice)
  }, [choice])

  const theme = useMemo<Theme>(
    () => ({
      scheme,
      choice,
      setChoice: (next) => {
        storage.set('choice', next)
        setChoice(next)
      },
      color: colors[scheme],
      face: (face) => facePalette(face, scheme),
    }),
    [scheme, choice],
  )
  return (
    <ThemeContext value={theme}>
      <View style={[{ flex: 1 }, variables[scheme]]}>{children}</View>
    </ThemeContext>
  )
}

export function useTheme(): Theme {
  const theme = use(ThemeContext)
  if (!theme) throw new Error('useTheme needs ThemeProvider above it')
  return theme
}
