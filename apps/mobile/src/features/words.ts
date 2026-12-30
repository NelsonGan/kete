import {
  type CareStatus,
  type Entry,
  formatKm,
  formatLitres,
  odometerRead,
  SERVICE,
  servicedKm,
  type Vehicle,
  type VehicleSummary,
} from '@kete/shared'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { tripName } from '@/features/claims/trips'
import { en } from '@/i18n/en'
import { shortDate } from '@/lib/dates'
import { joinList } from '@/lib/phrases'

type Job = keyof typeof en.jobs

/** What things are called, in one place, so a job has the same name on every screen. */
export function useWords() {
  const { t } = useTranslation()
  return useMemo(() => {
    const vehicle = (v: Vehicle) => v.name ?? v.model ?? t(`bodies.${v.body}`)
    /** Null while there is nothing to go by: a plate alone says nothing about distance. */
    const odometer = (v: Vehicle, { odo, readings }: Pick<VehicleSummary, 'odo' | 'readings'>) => {
      if (!odometerRead(v, readings) && (v.year === null || odo.km < 1_000)) return null
      const said = t('km', { km: formatKm(odo.km) })
      return odo.exact ? said : `~${said}`
    }
    const job = (item: string, title?: string | null) =>
      title || (item in en.jobs ? t(`jobs.${item as Job}`) : t('jobs.other'))
    /** `in 17 days`, `tomorrow`, `3 days ago`. */
    const inDays = (days: number) =>
      days === 0
        ? t('care.today')
        : days === 1
          ? t('care.tomorrow')
          : days > 0
            ? t('care.in', { days: t('days', { count: days }) })
            : t('care.ago', { days: t('days', { count: -days }) })
    /** Long waits are said in months: nobody thinks "in 640 days". */
    const span = (days: number) =>
      days >= 75 ? t('months', { count: Math.round(days / 30.4) }) : t('days', { count: days })
    const care = (s: CareStatus) =>
      s.reminder.item === SERVICE && s.serviceKm
        ? t('care.service', { km: formatKm(s.serviceKm) })
        : job(s.reminder.item, s.reminder.title)
    /** The shortest true thing about when: `1,370 km`, `17 days`, `Due now`. */
    const careLeft = (s: CareStatus) => {
      if (s.daysLeft <= 0) return t('care.dueNow')
      const byKm = s.kmLeft !== null && (s.dueOn === null || s.reminder.every_km !== null)
      return byKm && s.kmLeft !== null && s.kmLeft > 0
        ? t('km', { km: formatKm(s.kmLeft) })
        : span(s.daysLeft)
    }
    const careDetail = (s: CareStatus) => {
      const parts: string[] = []
      // Already past one of the two, so the other no longer matters.
      if (s.kmLeft !== null && s.kmLeft < 0) return t('care.over', { km: formatKm(-s.kmLeft) })
      if (s.dueOn && s.daysLeft < 0)
        return t('care.late', { days: t('days', { count: -s.daysLeft }) })
      if (s.kmLeft !== null) {
        parts.push(t('care.toGo', { km: formatKm(s.kmLeft) }))
      }
      if (s.dueOn) {
        parts.push(
          parts.length
            ? t('care.or', { date: shortDate(s.dueOn) })
            : t('care.by', { date: shortDate(s.dueOn) }),
        )
      }
      return parts.join(' ')
    }
    /** An entry's title and what is under it, the same in the logbook and on a receipt. */
    const entry = (e: Entry): { title: string; detail: string | null } => {
      switch (e.kind) {
        case 'fuel':
          return {
            title: e.place_name ?? t(`grades.${e.detail.grade}`),
            detail: `${formatLitres(e.detail.litres_ml)} L`,
          }
        case 'charge':
          return { title: e.place_name ?? t(`places.${e.detail.place}`), detail: null }
        case 'care': {
          const names = e.detail.items.map((i) => job(i.id, i.name))
          const serviced = servicedKm(e)
          return {
            title: serviced
              ? t('care.service', { km: formatKm(serviced) })
              : joinList(names.slice(0, 2)) || t('kinds.care'),
            detail: e.place_name ?? (e.detail.by === 'me' ? t('log.me') : null),
          }
        }
        case 'wash':
          return { title: t(`washes.${e.detail.type}`), detail: e.place_name }
        case 'toll':
          return {
            title:
              [e.detail.from, e.detail.to].filter(Boolean).join(' – ') ||
              e.place_name ||
              t('log.toll'),
            detail: t('kinds.toll'),
          }
        case 'parking':
          return {
            title: e.place_name ?? t('log.parking'),
            detail: e.place_name ? t('kinds.parking') : null,
          }
        case 'cover':
          return {
            title: e.detail.type === 'road_tax' ? t('log.roadTax') : t('log.insurance'),
            detail: t('receipt.validUntil', { date: shortDate(e.detail.until) }),
          }
        case 'other':
          return {
            title: e.detail.label || t(`log.otherTypes.${e.detail.type}`),
            detail: t('kinds.other'),
          }
        case 'work':
          return {
            title: tripName(e) ?? t('kinds.work'),
            detail: t('claims.line', { km: formatKm(e.detail.km) }),
          }
        default:
          return { title: t('kinds.odometer'), detail: null }
      }
    }
    return { vehicle, odometer, job, inDays, span, care, careLeft, careDetail, entry }
  }, [t])
}
