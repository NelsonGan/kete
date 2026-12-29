import { ALL_PARTS, formatKm, formatRm, type ServiceVisit, visitNote } from '@kete/shared'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useWords } from '@/features/words'
import { Divider, Sheet, Text } from '@/ui'

/** One line of the maker's bill: our word for the job, and theirs under it. */
function Line({ title, detail, sen }: { title: string; detail?: string; sen: number | null }) {
  return (
    <View className="flex-row items-baseline justify-between gap-4 py-1.5" accessible>
      <View className="min-w-0 flex-1">
        <Text variant="body">{title}</Text>
        {detail ? (
          <Text variant="caption" tone="ink3">
            {detail}
          </Text>
        ) : null}
      </View>
      {sen === null ? null : <Text variant="label">{formatRm(sen)}</Text>}
    </View>
  )
}

/** What one service is made of, line by line, as the maker prices it. */
export function BillSheet({ visit, onClose }: { visit: ServiceVisit | null; onClose: () => void }) {
  const { t } = useTranslation()
  const words = useWords()
  // Kept while the sheet slides away, so it does not empty on the way down.
  const last = useRef(visit)
  if (visit) last.current = visit
  const shown = visit ?? last.current
  if (!shown) return null
  const note = visitNote(shown)
  return (
    <Sheet
      open={visit !== null}
      onClose={onClose}
      title={t('care.service', { km: formatKm(shown.km) })}
    >
      <View className="pb-2">
        {shown.parts.length ? (
          <Text variant="caption" tone="ink3">
            {t('care.included')}
          </Text>
        ) : null}
        {shown.parts.map((part) => {
          const all = part.name === ALL_PARTS
          const title = all ? t('care.allParts') : part.job ? words.job(part.job) : part.name
          const same = all || title.toLowerCase() === part.name.toLowerCase()
          return (
            <Line
              key={`${part.name}${part.sen}`}
              title={title}
              detail={same ? undefined : part.name}
              sen={part.sen}
            />
          )
        })}
        {shown.labourSen ? <Line title={t('receipt.labour')} sen={shown.labourSen} /> : null}
        {shown.taxSen ? <Line title={t('care.tax')} sen={shown.taxSen} /> : null}
        {shown.offSen ? <Line title={t('care.packageOff')} sen={-shown.offSen} /> : null}
        <View className="py-1.5">
          <Divider />
        </View>
        <View className="flex-row items-baseline justify-between gap-4">
          <Text variant="fact">{t('receipt.total')}</Text>
          <Text variant="title">{shown.sen ? formatRm(shown.sen) : t('care.free')}</Text>
        </View>
        {note ? (
          <Text variant="caption" tone="ink2">
            {t(note === 'check' ? 'care.checkOnly' : 'care.totalOnly')}
          </Text>
        ) : null}
      </View>
    </Sheet>
  )
}
