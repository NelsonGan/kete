import {
  costWord,
  type Entry,
  formatLitres,
  formatRm,
  formatRmShort,
  formatSen,
  monthSummary,
  shiftMonth,
  type Vehicle,
  type VehicleSummary,
  whatChanged,
} from '@kete/shared'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { monthName } from '@/lib/dates'

/** A month in two lines: what it came to, and the one thing that made it different. */
export function useRecap() {
  const { t } = useTranslation()
  return useCallback(
    (
      vehicles: readonly { vehicle: Vehicle; summary: VehicleSummary }[],
      entries: readonly Entry[],
      month: string,
      quotaMl: number | null,
    ): { title: string; body: string } => {
      const before = shiftMonth(month, -1)
      // The vehicle most was spent on. Adding up a car and a motorcycle would
      // give a cost per kilometre that is nobody's.
      const all = vehicles.map(({ vehicle, summary }) => {
        const mine = entries.filter((e) => e.vehicle_id === vehicle.id)
        const of = (m: string) => monthSummary(vehicle, mine, summary.readings, m, Date.now())
        return { vehicle, now: of(month), earlier: of(before) }
      })
      const top = all.reduce((a, b) => (b.now.costs.totalSen > a.now.costs.totalSen ? b : a))
      const { now, earlier } = top
      const names = { month: monthName(month), amount: formatRm(now.costs.totalSen) }
      const gap = now.costs.totalSen - earlier.costs.totalSen
      const changed = whatChanged(now, earlier)
      const lines: string[] = []
      if (earlier.costs.totalSen > 0) {
        lines.push(
          Math.abs(gap) < 1_000
            ? t('recap.same', { month: monthName(before) })
            : t(gap < 0 ? 'recap.less' : 'recap.more', {
                month: monthName(before),
                amount: formatRmShort(Math.round(Math.abs(gap) / 100) * 100),
              }),
        )
        if (changed && Math.sign(changed.bySen) === Math.sign(gap)) {
          lines.push(
            t('recap.because', {
              group: t(`groups.${costWord(changed.group, top.vehicle)}`).toLowerCase(),
            }),
          )
        }
      }
      if (quotaMl !== null) lines.push(t('recap.quota', { litres: formatLitres(quotaMl) }))
      return {
        title:
          now.senPerKm === null
            ? t('recap.push', names)
            : t('recap.pushKm', { ...names, sen: formatSen(now.senPerKm) }),
        body: lines.join(' '),
      }
    },
    [t],
  )
}
