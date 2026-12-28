import { fillAdvice, formatRm, thirstier, type Vehicle } from '@kete/shared'
import { useRouter } from 'expo-router'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useDriver, useQuota, useReference, useSummary } from '@/data'
import { sayDate, today } from '@/lib/dates'
import { Icon, Notice } from '@/ui'
import { fillContextOf } from './fill'

function useFillAdvice(vehicle: Vehicle) {
  const { prices } = useReference()
  const summary = useSummary(vehicle)
  const quota = useQuota(useDriver(vehicle))
  return useMemo(() => {
    const context = fillContextOf(vehicle, summary, quota)
    return context ? fillAdvice(prices, today(), context) : null
  }, [vehicle, summary, quota, prices])
}

/** Fill tonight, or wait for the new price. Shown only when it changes what this tank costs. */
export function FillAdviceNotice({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const advice = useFillAdvice(vehicle)
  if (!advice || !vehicle.grade) return null
  const names = { grade: t(`grades.${vehicle.grade}`), sen: advice.bySen }
  const amount = formatRm(advice.savesSen)
  return (
    <Notice
      look={advice.when === 'tonight' ? 'warn' : 'card'}
      icon="gas-pump-fill"
      title={
        advice.reset
          ? t('insights.reset', { day: sayDate(advice.reset) })
          : advice.when === 'tonight'
            ? t('insights.tonight', names)
            : t('insights.wait', { ...names, day: sayDate(advice.from) })
      }
      detail={t(advice.when === 'tonight' ? 'insights.tonightDetail' : 'insights.waitDetail', {
        amount,
      })}
    />
  )
}

/** Two thirsty tanks in a row, which a driver rarely notices by themselves. */
export function ThirstNotice({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const { tanks } = useSummary(vehicle)
  const more = useMemo(() => thirstier(tanks), [tanks])
  if (more === null) return null
  return (
    <Notice
      look="warn"
      icon="warning-fill"
      title={t('insights.thirsty', { percent: Math.round(more * 100) })}
      detail={t('insights.thirstyDetail')}
      onPress={() => router.push('/use')}
      end={<Icon name="caret-right-bold" size={18} tone="yellow-text" />}
    />
  )
}
