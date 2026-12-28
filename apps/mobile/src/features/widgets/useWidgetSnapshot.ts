import {
  monthOf,
  monthRange,
  quotaState,
  summariseAhead,
  type WidgetWords,
  widgetMoments,
  widgetSnapshot,
} from '@kete/shared'
import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentVehicle, useReference, useSyncStatus, useTable, useVehicles } from '@/data'
import { claimed, driverOf, useNow } from '@/data/summary'
import { useWords } from '@/features/words'
import { monthName } from '@/lib/dates'
import { publishWidgets } from './publish'

function useWidgetWords(): WidgetWords {
  const { t } = useTranslation()
  const words = useWords()
  return useMemo(
    () => ({
      nothingDue: t('dash.nothingDue'),
      vehicle: words.vehicle,
      gauge: (kind, value) => ({
        label: t(`widgets.${kind}`),
        line: t(`widgets.line.${kind}`, { value }),
      }),
      resetsIn: (days) => t('widgets.resetsIn', { days: t('days', { count: days }) }),
      aboutKm: (km) => t('widgets.aboutKm', { km }),
      care: words.care,
      careLeft: words.careLeft,
      cover: (what) =>
        t(what === 'both' ? 'dash.cover' : what === 'insurance' ? 'log.insurance' : 'log.roadTax'),
      coverLeft: (days) =>
        days < 0 ? t('widgets.expired') : days === 0 ? t('today') : words.span(days),
      month: monthName,
      senPerKm: (sen) => t('receipt.senKm', { sen }),
      group: (group, electric) =>
        t(`widgets.groups.${group === 'fuel' && electric ? 'charge' : group}`),
    }),
    [t, words],
  )
}

/**
 * Leaves the widgets a fresh week ahead whenever something changes, a few seconds
 * after it stops changing. Mounted once, for the whole app.
 */
export function useWidgetSnapshot(): void {
  const words = useWidgetWords()
  const vehicles = useVehicles()
  const [current] = useCurrentVehicle()
  const entries = useTable('entry')
  const reminders = useTable('reminder')
  const people = useTable('person')
  const { reference } = useReference()
  const { ready } = useSyncStatus()
  const since = useNow()
  const currentId = current?.id ?? null

  useEffect(() => {
    // Before the first sync an empty garage only means it has not arrived yet.
    if (!ready && vehicles.length === 0) return
    const timer = setTimeout(() => {
      const now = Math.max(since, Date.now())
      const every = Object.values(entries)
      const all = Object.values(reminders)
      const drivers = Object.values(people).sort((a, b) => a.sort - b.sort)
      const moments = widgetMoments(now)
      // A quota only looks at its own month, and none of these is before this one.
      const [monthStart] = monthRange(monthOf(now))
      const recent = every.filter((e) => e.at >= monthStart)
      const quotas = new Map(
        drivers
          .filter((p) => p.budi)
          .map((p) => [
            p.id,
            moments.map((at) => quotaState(p, recent, reference.budi95.quota, at)),
          ]),
      )
      publishWidgets(
        widgetSnapshot(
          {
            current: currentId,
            vehicles: vehicles.map((vehicle) => {
              const driver = driverOf(
                vehicle,
                drivers.filter((p) => p.garage_id === vehicle.garage_id),
              )
              const quota = driver ? quotas.get(driver.id) : undefined
              const summaries = summariseAhead(
                {
                  vehicle,
                  entries: every.filter((e) => e.vehicle_id === vehicle.id),
                  reminders: all,
                  now,
                  claimed: claimed(vehicle),
                },
                moments,
              )
              return {
                vehicle,
                days: summaries.map((summary, i) => ({
                  at: moments[i] ?? now,
                  summary,
                  quota: quota?.[i] ?? null,
                })),
              }
            }),
          },
          words,
        ),
      )
    }, 3_000)
    return () => clearTimeout(timer)
  }, [vehicles, currentId, entries, reminders, people, reference, ready, since, words])
}
