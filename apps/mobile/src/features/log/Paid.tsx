import { formatRm, formatRmShort, group } from '@kete/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import {
  Button,
  Card,
  Chip,
  ChipWrap,
  Icon,
  type Key,
  Keypad,
  Money,
  Press,
  press,
  Ruler,
  Sheet,
  Text,
} from '@/ui'

/** What it cost: slide it, tap a usual amount, or press the number to type it. */
export function PaidCard({
  value,
  onChange,
  max = 100,
  major = 10,
  step = 1,
  usual = [],
  title,
}: {
  value: number
  onChange: (sen: number) => void
  max?: number
  major?: number
  /** Ringgit to a tick, for amounts nobody counts one by one. */
  step?: number
  usual?: readonly number[]
  title?: string
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <Card className="gap-2 pb-4">
      <Press
        onPress={() => setOpen(true)}
        accessibilityLabel={`${title ?? t('log.paid')}, ${formatRm(value)}`}
        className="flex-row items-center justify-between gap-3"
      >
        <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
          <Text variant="label" numberOfLines={2} style={{ flexShrink: 1 }}>
            {title ?? t('log.paid')}
          </Text>
          <Icon name="keyboard-bold" size={17} tone="ink3" />
        </View>
        <Money sen={value} variant="title" />
      </Press>
      <Ruler
        label={title ?? t('log.paid')}
        value={Math.round(Math.min(max, value / 100) / step)}
        max={Math.ceil(max / step)}
        major={major / step}
        onChange={(ticks) => onChange(ticks * step * 100)}
        format={(ticks) => group(ticks * step)}
      />
      {usual.length ? (
        <ChipWrap>
          {usual.map((sen) => (
            <Chip
              key={sen}
              look="inset"
              title={formatRmShort(sen)}
              on={sen === value}
              onPress={() => onChange(sen)}
            />
          ))}
        </ChipWrap>
      ) : null}
      <AmountSheet
        open={open}
        onClose={() => setOpen(false)}
        value={value}
        onChange={onChange}
        title={title ?? t('log.paid')}
      />
    </Card>
  )
}

export function AmountSheet({
  open,
  onClose,
  value,
  onChange,
  title,
  maxDigits = 6,
}: {
  open: boolean
  onClose: () => void
  value: number
  onChange: (sen: number) => void
  title: string
  maxDigits?: number
}) {
  const { t } = useTranslation()
  const [text, setText] = useState<string | null>(null)
  const sen = text === null ? value : Math.round(Number(text || '0') * 100)
  const done = () => {
    onChange(sen)
    setText(null)
    onClose()
  }
  const onKey = (key: Key) =>
    setText(
      press(text ?? (value / 100).toFixed(2), key, {
        decimals: 2,
        maxDigits,
        fresh: text === null,
      }),
    )
  return (
    <Sheet
      open={open}
      onClose={done}
      title={title}
      footer={<Button title={t('done')} onPress={done} />}
    >
      <View className="items-center py-2">
        <Money sen={sen} variant="large" />
      </View>
      <Keypad onKey={onKey} labels={{ back: t('backspace'), point: t('point') }} />
    </Sheet>
  )
}
