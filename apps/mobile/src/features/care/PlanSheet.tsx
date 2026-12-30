import { formatKm, formatRmShort, planEachSen, planYears, type ServicePlan } from '@kete/shared'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useWords } from '@/features/words'
import { joinList } from '@/lib/phrases'
import { FinePrint, Sheet, Text } from '@/ui'
import { useLast } from './useLast'

/** How long a plan runs: `3 years or 60,000 km`. */
export function usePlanSpan() {
  const { t } = useTranslation()
  return (plan: ServicePlan): string => {
    const years = planYears(plan)
    const age = years ? t('care.years', { count: years }) : ''
    if (plan.fromKm && plan.toKm)
      return t('care.planSpan', { from: formatKm(plan.fromKm), to: formatKm(plan.toKm), age })
    return plan.toKm ? t('care.planUntil', { months: age, km: formatKm(plan.toKm) }) : age
  }
}

/** What a plan covers, and who may buy it. */
export function PlanSheet({ plan, onClose }: { plan: ServicePlan | null; onClose: () => void }) {
  const { t } = useTranslation()
  const words = useWords()
  const span = usePlanSpan()
  const shown = useLast(plan)
  if (!shown) return null
  const each = planEachSen(shown)
  return (
    <Sheet
      open={plan !== null}
      onClose={onClose}
      title={`${shown.make} ${shown.model}, ${shown.name}`}
    >
      <View className="gap-4">
        <View>
          <Text variant="title">{formatRmShort(shown.sen)}</Text>
          {each ? (
            <Text tone="ink2">{t('care.planEach', { amount: formatRmShort(each) })}</Text>
          ) : null}
        </View>
        <View className="gap-3">
          <FinePrint icon="calendar-dots-fill" title={span(shown)} />
          {shown.jobs ? (
            <FinePrint
              icon="wrench-fill"
              title={joinList(shown.jobs.map((job) => words.job(job)))}
            />
          ) : null}
          {shown.only ? (
            <FinePrint
              icon="info-fill"
              title={t(shown.only === 'new' ? 'care.planNew' : 'care.planBeforeFreeEnds')}
            />
          ) : null}
        </View>
      </View>
    </Sheet>
  )
}
