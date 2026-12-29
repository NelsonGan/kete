import { Children, Fragment, type ReactNode } from 'react'
import { Linking, View } from 'react-native'
import { useTheme } from '@/theme'
import { cn } from './cn'
import { OffFace } from './face'
import { Icon, type IconName } from './Icon'
import { Press } from './Press'
import { Text, type Tone } from './Text'

/** A soft white panel. Everything on a screen that belongs together shares one. */
export function Card({
  children,
  className,
  onPress,
  label,
}: {
  children: ReactNode
  className?: string
  onPress?: () => void
  label?: string
}) {
  const classes = cn('rounded-card bg-card p-[18px]', className)
  const body = <OffFace>{children}</OffFace>
  if (!onPress) {
    return <View className={classes}>{body}</View>
  }
  return (
    <Press onPress={onPress} className={classes} accessibilityLabel={label}>
      {body}
    </Press>
  )
}

export function Divider() {
  return <View className="h-px bg-line" />
}

/** Rows of one card with a hairline between each. */
export function Rows({ children }: { children: ReactNode }) {
  const items = Children.toArray(children)
  return (
    <View>
      {items.map((child, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the rows are in a fixed order
        <Fragment key={i}>
          {i > 0 ? <Divider /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  )
}

/**
 * One line of a list: something at the start, a title over a detail, something
 * at the end. Every list in the app is made of these.
 */
export function Row({
  start,
  title,
  detail,
  detailTone = 'ink3',
  end,
  onPress,
  chevron,
  titleLines = 1,
  detailLines = 2,
  selected,
}: {
  start?: ReactNode
  title: ReactNode
  detail?: ReactNode
  detailTone?: Tone
  end?: ReactNode
  onPress?: () => void
  chevron?: boolean
  titleLines?: number
  detailLines?: number
  /** For one of a few to choose from: says whether it is the one. */
  selected?: boolean
}) {
  const body = (
    <>
      {start}
      <View className="min-w-0 flex-1">
        {typeof title === 'string' ? (
          <Text variant="label" numberOfLines={titleLines}>
            {title}
          </Text>
        ) : (
          title
        )}
        {typeof detail === 'string' ? (
          <Text variant="support" tone={detailTone} numberOfLines={detailLines}>
            {detail}
          </Text>
        ) : (
          detail
        )}
      </View>
      {end}
      {chevron ? <Icon name="caret-right-bold" size={18} tone="ink3" /> : null}
    </>
  )
  const classes = 'min-h-[64px] flex-row items-center gap-3 py-2.5'
  return onPress ? (
    <Press onPress={onPress} className={classes} accessibilityState={{ selected }}>
      {body}
    </Press>
  ) : (
    <View className={classes}>{body}</View>
  )
}

/** A small line: an icon, what it is, and a fact at the end. One with a `url` opens its source. */
export function FinePrint({
  icon,
  title,
  end,
  url,
}: {
  icon: IconName
  title: string
  end?: string
  url?: string
}) {
  const body = (
    <>
      <Icon name={icon} size={18} tone="ink2" />
      <View className="min-w-0 flex-1 flex-row flex-wrap justify-between gap-x-3">
        <Text variant="caption" tone={end ? 'ink' : 'ink3'}>
          {title}
        </Text>
        {end ? (
          <Text
            variant="caption"
            tone="ink3"
            style={url ? { textDecorationLine: 'underline' } : undefined}
          >
            {end}
          </Text>
        ) : null}
      </View>
    </>
  )
  const classes = 'flex-row items-center gap-3'
  return url ? (
    <Press
      className={classes}
      hitSlop={6}
      accessibilityRole="link"
      onPress={() => void Linking.openURL(url)}
    >
      {body}
    </Press>
  ) : (
    <View className={classes} accessible>
      {body}
    </View>
  )
}

/** An amount at the end of a row, with when it was under it. */
export function RowAmount({ amount, detail }: { amount: string; detail?: string }) {
  return (
    <View className="items-end">
      <Text variant="label" numberOfLines={1}>
        {amount}
      </Text>
      {detail ? (
        <Text variant="caption" tone="ink3" numberOfLines={1}>
          {detail}
        </Text>
      ) : null}
    </View>
  )
}

/** A label over a card, with something small to do at the end of the line. */
export function Section({
  title,
  action,
  onAction,
  children,
}: {
  title: string
  action?: string
  onAction?: () => void
  children: ReactNode
}) {
  return (
    <View className="gap-2.5">
      <View className="flex-row items-center justify-between px-1">
        <Text variant="label" accessibilityRole="header">
          {title}
        </Text>
        {action && onAction ? (
          <Press onPress={onAction} hitSlop={10}>
            <Text variant="small" tone="ink2">
              {action}
            </Text>
          </Press>
        ) : null}
      </View>
      {children}
    </View>
  )
}

/** Something to know or do, set apart from the form around it. */
export function Notice({
  icon,
  title,
  detail,
  look = 'card',
  end,
  onPress,
}: {
  icon?: IconName
  title: string
  detail?: string | null
  look?: 'card' | 'warn' | 'bad'
  end?: ReactNode
  onPress?: () => void
}) {
  const { color } = useTheme()
  const look_ =
    look === 'warn'
      ? { background: color['yellow-tint'], ink: color['yellow-text'] }
      : look === 'bad'
        ? { background: color['bad-tint'], ink: color.bad }
        : { background: color.card, ink: color.ink }
  const body = (
    <>
      {icon ? (
        look === 'card' ? (
          <View className="h-11 w-11 items-center justify-center rounded-tile bg-inset">
            <Icon name={icon} size={23} color={look_.ink} />
          </View>
        ) : (
          <Icon name={icon} size={25} color={look_.ink} />
        )
      ) : null}
      <View className="min-w-0 flex-1">
        <Text variant="label" color={look_.ink}>
          {title}
        </Text>
        {detail ? (
          <Text variant="support" color={look === 'card' ? color.ink3 : look_.ink}>
            {detail}
          </Text>
        ) : null}
      </View>
      {end}
    </>
  )
  const classes = 'flex-row items-center gap-3 rounded-[22px] px-4 py-3.5'
  return onPress ? (
    <Press className={classes} style={{ backgroundColor: look_.background }} onPress={onPress}>
      {body}
    </Press>
  ) : (
    <View
      className={classes}
      style={{ backgroundColor: look_.background }}
      accessibilityRole="alert"
    >
      {body}
    </View>
  )
}

/** What a list says before it has anything in it. */
export function Empty({
  icon,
  title,
  detail,
  children,
}: {
  icon: IconName
  title: string
  detail?: string
  children?: ReactNode
}) {
  return (
    <View className="items-center gap-2 px-6 py-10">
      <View className="mb-2 h-16 w-16 items-center justify-center rounded-[22px] bg-card">
        <Icon name={icon} size={32} />
      </View>
      <Text variant="fact" center>
        {title}
      </Text>
      {detail ? (
        <Text variant="support" tone="ink2" center>
          {detail}
        </Text>
      ) : null}
      {children ? <View className="mt-3 self-stretch">{children}</View> : null}
    </View>
  )
}
