import { addMonths, type DateString } from '@kete/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { longDate, today } from '@/lib/dates'
import { Button, Calendar, Card, Chip, ChipWrap, Icon, Row, Sheet } from '@/ui'
import { MonthSwitch } from './parts'

/** A day that is not now: an expiry, or when something was last done. */
export function DateSheet({
  open,
  onClose,
  title,
  value,
  onChange,
  min,
  max,
  quick = [],
  clear,
}: {
  open: boolean
  onClose: () => void
  title: string
  value: DateString | null
  onChange: (date: DateString | null) => void
  min?: DateString
  max?: DateString
  quick?: readonly { title: string; date: DateString }[]
  /** Words for having no date at all, when that is an answer. */
  clear?: string
}) {
  const { t } = useTranslation()
  const [month, setMonth] = useState((value ?? quick[0]?.date ?? today()).slice(0, 7))
  const pick = (date: DateString | null) => {
    onChange(date)
    if (date) setMonth(date.slice(0, 7))
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={<Button title={t('done')} onPress={onClose} />}
    >
      {quick.length || clear ? (
        <ChipWrap>
          {quick.map((q) => (
            <Chip
              key={q.title}
              title={q.title}
              on={q.date === value}
              onPress={() => pick(q.date)}
            />
          ))}
          {clear ? <Chip title={clear} on={value === null} onPress={() => pick(null)} /> : null}
        </ChipWrap>
      ) : null}
      <Card>
        <MonthSwitch
          month={month}
          onChange={setMonth}
          min={min?.slice(0, 7)}
          max={max?.slice(0, 7)}
        />
        <Calendar
          month={month}
          today={today()}
          selected={value}
          min={min}
          max={max}
          onPick={pick}
        />
      </Card>
    </Sheet>
  )
}

export function DateRow({
  title,
  value,
  onChange,
  min,
  max,
  quick,
  clear,
  placeholder,
}: {
  title: string
  value: DateString | null
  onChange: (date: DateString | null) => void
  min?: DateString
  max?: DateString
  quick?: readonly { title: string; date: DateString }[]
  clear?: string
  placeholder: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Row
        start={
          <View className="h-10 w-10 items-center justify-center rounded-full bg-inset">
            <Icon name="calendar-dots-fill" size={21} />
          </View>
        }
        title={value ? longDate(value) : placeholder}
        detail={title}
        chevron
        onPress={() => setOpen(true)}
      />
      <DateSheet
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        value={value}
        onChange={onChange}
        min={min}
        max={max}
        quick={quick}
        clear={clear}
      />
    </>
  )
}

/** A year on from the last expiry, or from today when it had already lapsed. */
export function nextExpiry(current: DateString | null, now = today()): DateString {
  const from = current && current >= addMonths(now, -1) ? current : now
  return addMonths(from, 12)
}
