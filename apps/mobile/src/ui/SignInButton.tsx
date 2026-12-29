import {
  AppleAuthenticationButton,
  AppleAuthenticationButtonStyle,
  AppleAuthenticationButtonType,
} from 'expo-apple-authentication'
import type { ReactNode } from 'react'
import { ActivityIndicator, Text as NativeText, Platform, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { useTheme } from '@/theme'
import { Icon } from './Icon'
import { Press } from './Press'

const HEIGHT = 56

/** Apple's own button, drawn by the phone. */
export function AppleSignIn({ onPress, busy }: { onPress: () => void; busy?: boolean }) {
  const { scheme } = useTheme()
  const dark = scheme === 'dark'
  if (busy) {
    return (
      <View
        className="items-center justify-center rounded-full"
        style={{ height: HEIGHT, backgroundColor: dark ? '#FFFFFF' : '#000000' }}
      >
        <ActivityIndicator color={dark ? '#000000' : '#FFFFFF'} />
      </View>
    )
  }
  return (
    <AppleAuthenticationButton
      key={scheme}
      buttonType={AppleAuthenticationButtonType.CONTINUE}
      buttonStyle={
        dark ? AppleAuthenticationButtonStyle.WHITE : AppleAuthenticationButtonStyle.BLACK
      }
      cornerRadius={HEIGHT / 2}
      style={{ height: HEIGHT, width: '100%' }}
      onPress={onPress}
    />
  )
}

/** The fill, outline and ink Google asks for, by day and by night. */
const GOOGLE = {
  light: { background: '#FFFFFF', border: '#747775', ink: '#1F1F1F' },
  dark: { background: '#131314', border: '#8E918F', ink: '#E3E3E3' },
}

function Outlined({
  title,
  mark,
  onPress,
  busy,
}: {
  title: string
  mark: ReactNode
  onPress: () => void
  busy?: boolean
}) {
  const { scheme } = useTheme()
  const look = GOOGLE[scheme]
  return (
    <Press
      onPress={onPress}
      disabled={busy}
      accessibilityLabel={title}
      accessibilityState={{ busy: Boolean(busy) }}
      className="flex-row items-center justify-center gap-3 rounded-full px-6"
      style={{
        minHeight: HEIGHT,
        backgroundColor: look.background,
        borderWidth: 1,
        borderColor: look.border,
      }}
    >
      {busy ? (
        <ActivityIndicator color={look.ink} />
      ) : (
        <>
          {mark}
          <NativeText
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
            // The phone's own type, to match the button Apple draws beside it.
            style={{
              fontFamily: Platform.OS === 'android' ? 'sans-serif-medium' : undefined,
              fontWeight: Platform.OS === 'android' ? undefined : '500',
              fontSize: 20,
              color: look.ink,
              flexShrink: 1,
            }}
          >
            {title}
          </NativeText>
        </>
      )}
    </Press>
  )
}

export function GoogleSignIn(props: { title: string; onPress: () => void; busy?: boolean }) {
  return (
    <Outlined
      {...props}
      mark={
        <Svg width={20} height={20} viewBox="0 0 48 48">
          <Path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
          />
          <Path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
          />
          <Path
            fill="#FBBC05"
            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
          />
          <Path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
          />
        </Svg>
      }
    />
  )
}

/** The same shape again, so three ways in look like three equal choices. */
export function EmailSignIn(props: { title: string; onPress: () => void }) {
  const { scheme } = useTheme()
  return (
    <Outlined
      {...props}
      mark={<Icon name="envelope-simple-fill" size={21} color={GOOGLE[scheme].ink} />}
    />
  )
}
