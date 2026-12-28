import type { ComponentProps } from 'react'
import { Pressable } from 'react-native'
import { haptic } from '@/lib/haptics'
import { cn } from './cn'

/**
 * Anything that can be pressed. The answer to a finger is instant, not animated:
 * only four things in Kete move, and this is not one of them.
 */
export function Press({
  className,
  onPress,
  feel = 'tap',
  disabled,
  ...props
}: ComponentProps<typeof Pressable> & { feel?: 'tap' | 'tick' | 'none' }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled), ...props.accessibilityState }}
      disabled={disabled}
      hitSlop={4}
      {...props}
      className={cn('active:scale-[0.975] active:opacity-85', className)}
      onPress={
        onPress
          ? (event) => {
              if (feel !== 'none') haptic[feel]()
              onPress(event)
            }
          : undefined
      }
    />
  )
}
