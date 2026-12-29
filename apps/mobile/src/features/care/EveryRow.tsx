import { formatKm } from '@kete/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { Button, Chip, ChipWrap, type Key, Keypad, Num, press, Row, Sheet, Text } from '@/ui'

/** How often a job comes round, in kilometres or in months: tap a usual one, or type it. */
export function EveryRow({
  title,
  unit,
  value,
  presets,
  max,
  needed,
  onChange,
}: {
  title: string
  unit?: string
  value: number | null
  presets: readonly number[]
  max: number
  /** The other one is off, so this one cannot be. */
  needed: boolean
  onChange: (value: number | null) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  // Null until a key is pressed, and the first one starts a new number.
  const [text, setText] = useState<string | null>(null)
  const shown = text === null ? value : Number(text) || null
  const finish = (next: number | null) => {
    if (next !== value && !(next === null && needed)) onChange(next)
    setText(null)
    setOpen(false)
  }
  const said = (every: number | null) =>
    every === null ? t('care.off') : [formatKm(every), unit].filter(Boolean).join(' ')
  return (
    <>
      <Row
        title={title}
        end={
          <Text variant="label" tone={value === null ? 'ink3' : 'ink'}>
            {said(value)}
          </Text>
        }
        chevron
        onPress={() => setOpen(true)}
      />
      <Sheet
        open={open}
        onClose={() => finish(shown)}
        title={title}
        footer={<Button title={t('done')} onPress={() => finish(shown)} />}
      >
        <View className="items-center py-2">
          <Num
            variant="large"
            value={shown === null ? '0' : formatKm(shown)}
            unit={unit}
            tone={shown === null ? 'ink4' : 'ink'}
          />
        </View>
        <ChipWrap>
          {needed ? null : (
            <Chip title={t('care.off')} on={shown === null} onPress={() => finish(null)} />
          )}
          {presets.map((preset) => (
            <Chip
              key={preset}
              title={formatKm(preset)}
              on={shown === preset}
              onPress={() => finish(preset)}
            />
          ))}
        </ChipWrap>
        <Keypad
          onKey={(key: Key) =>
            setText((before) => {
              const next = press(before ?? String(value ?? ''), key, {
                decimals: 0,
                maxDigits: String(max).length,
                fresh: before === null,
              })
              return Number(next) > max ? String(max) : next
            })
          }
          decimal={false}
          labels={{ back: t('backspace'), point: t('point') }}
        />
      </Sheet>
    </>
  )
}
