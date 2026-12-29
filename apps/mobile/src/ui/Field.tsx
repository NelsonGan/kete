import { type ComponentRef, type ReactNode, useRef, useState } from 'react'
import { Platform, Pressable, TextInput, type TextInputProps, View } from 'react-native'
import { fonts, useTheme } from '@/theme'
import { Icon } from './Icon'
import { Press } from './Press'
import { Text } from './Text'

function Frame({
  children,
  focused,
  error,
}: {
  children: ReactNode
  focused?: boolean
  error?: boolean
}) {
  const { color } = useTheme()
  return (
    <View
      className="min-h-[62px] flex-row items-center gap-3 rounded-[20px] px-4 py-2"
      style={{
        backgroundColor: color.card,
        borderWidth: 2.5,
        borderColor: error ? color.bad : focused ? color.ink : 'transparent',
      }}
    >
      {children}
    </View>
  )
}

type Input = ComponentRef<typeof TextInput>

interface FieldProps extends Omit<TextInputProps, 'style' | 'onFocus' | 'onBlur'> {
  label: string
  /** What is wrong, said in place of the label. */
  error?: string | null
  end?: ReactNode
  suffix?: string
}

/** A label over what was typed, in one soft box. The label says what is wrong when something is. */
export function Field({ label, error, end, suffix, ...props }: FieldProps) {
  const { color, scheme } = useTheme()
  const [focused, setFocused] = useState(false)
  const input = useRef<Input>(null)
  return (
    // The whole box is the target, not only the line of text in it.
    <Pressable accessible={false} onPress={() => input.current?.focus()}>
      <Frame focused={focused} error={Boolean(error)}>
        <View className="min-w-0 flex-1">
          <Text
            variant="caption"
            // The field says its own label. Read out twice, it sounds like two fields.
            accessibilityElementsHidden
            importantForAccessibility="no"
            color={error ? color.bad : color.ink3}
            style={error ? { fontFamily: fonts.bold } : undefined}
          >
            {error || label}
          </Text>
          <View className="flex-row items-center">
            <TextInput
              ref={input}
              accessibilityLabel={label}
              placeholderTextColor={color.ink4}
              // Android paints this over the text as it is. iOS thins it, and colours the cursor.
              selectionColor={Platform.OS === 'android' ? `${color.ink}33` : color.ink}
              cursorColor={color.ink}
              keyboardAppearance={scheme}
              maxFontSizeMultiplier={1.25}
              {...props}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              style={{
                flex: 1,
                padding: 0,
                margin: 0,
                minHeight: 24,
                fontFamily: fonts.bold,
                fontSize: 17,
                letterSpacing: -0.2,
                color: color.ink,
                includeFontPadding: false,
              }}
            />
            {suffix ? (
              <Text variant="support" tone="ink3">
                {suffix}
              </Text>
            ) : null}
          </View>
        </View>
        {error ? <Icon name="warning-circle-fill" size={23} color={color.bad} /> : end}
      </Frame>
    </Pressable>
  )
}

/** The same box, for something chosen rather than typed. */
export function PickField({
  label,
  value,
  placeholder,
  onPress,
}: {
  label: string
  value?: string | null
  placeholder?: string
  onPress: () => void
}) {
  return (
    <Press onPress={onPress} accessibilityLabel={`${label}, ${value || placeholder || ''}`}>
      <Frame>
        <View className="min-w-0 flex-1">
          <Text variant="caption" tone="ink3">
            {label}
          </Text>
          <Text variant="label" tone={value ? 'ink' : 'ink4'} numberOfLines={1}>
            {value || placeholder}
          </Text>
        </View>
        <Icon name="caret-right-bold" size={18} tone="ink3" />
      </Frame>
    </Press>
  )
}

/** The same box, for something only to be read. */
export function ReadField({
  label,
  value,
  end,
}: {
  label: string
  value: string
  end?: ReactNode
}) {
  return (
    <Frame>
      <View className="min-w-0 flex-1" accessible accessibilityLabel={`${label}, ${value}`}>
        <Text variant="caption" tone="ink3">
          {label}
        </Text>
        <Text variant="label">{value}</Text>
      </View>
      {end}
    </Frame>
  )
}
