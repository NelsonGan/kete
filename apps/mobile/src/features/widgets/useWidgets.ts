import {
  type DateString,
  monthOf,
  monthRange,
  quotaState,
  summariseAhead,
  type WidgetWords,
  wholeDriver,
  widgetMoments,
  widgetSnapshot,
  withOwnBudi,
} from '@kete/shared'
import { useCallback, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useAccount,
  useCurrentVehicle,
  useGarages,
  useOwnGarage,
  useReference,
  useSyncStatus,
  useTable,
  useVehicles,
} from '@/data'
import { claimed, driverOf, useNow } from '@/data/summary'
import { useSpot } from '@/features/park/spot'
import { useWords } from '@/features/words'
import { monthName, sayClock, shortDate, weekdayShort } from '@/lib/dates'
import { type VehiclePictures, widgetDocument } from './document'
import { pictureFile, useDrawnVehicles, useWidgetPictures } from './pictures'
import { useWidgetPrefs } from './prefs'
import { publishWidgets, soon } from './publish'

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
      more: (count) => t('widgets.more', { n: count }),
      odometer: words.odometer,
      odometerLabel: (month) => t(month ? 'widgets.driven' : 'log.odometerTitle'),
      monthKm: (km) => t('widgets.monthKm', { km }),
      litres: (litres) => `${litres} L`,
      prices: {
        title: t('widgets.names.prices'),
        unit: t('widgets.perLitre'),
        grade: (grade, budi) => {
          const name = t(`grades.${grade}`)
          return !budi ? name : grade === '95' ? 'BUDI95' : t('receipt.budiLine', { grade: name })
        },
        sen: (sen) => t('widgets.sen', { sen: `${sen > 0 ? '+' : '-'}${Math.abs(sen)}` }),
        until: (date: DateString) =>
          t('widgets.until', { date: `${weekdayShort(date)} ${shortDate(date)}` }),
        newer: t('widgets.newer'),
      },
      parked: {
        title: t('widgets.parked'),
        none: t('widgets.notParked'),
        save: t('park.save'),
        since: (at) => t('widgets.since', { time: sayClock(at) }),
        until: (at) => t('widgets.paidUntil', { time: sayClock(at) }),
        over: t('widgets.over'),
      },
      action: (action, electric) =>
        t(`widgets.actions.${action === 'fuel' && electric ? 'charge' : action}`),
    }),
    [t, words],
  )
}

/** The account's word on it, or the garage's while there is no account to ask. */
export function useWidgetsPro(): boolean {
  const { data: account } = useAccount()
  const garages = useGarages()
  return account?.pro ?? garages.some((garage) => garage.pro)
}

/**
 * Makes what the widgets are left: a week ahead for every vehicle, and the files its
 * pictures are in. `pro` is said by whoever asks, because a preview shows every widget.
 */
export function useWidgetDocument() {
  const words = useWidgetWords()
  const vehicles = useVehicles()
  const [current] = useCurrentVehicle()
  const entries = useTable('entry')
  const reminders = useTable('reminder')
  const people = useTable('person')
  const own = useOwnGarage()?.id ?? null
  const { reference, prices } = useReference()
  const since = useNow()
  const prefs = useWidgetPrefs()
  const spot = useSpot()
  const drawn = useWidgetPictures()
  const currentId = current?.id ?? null

  return useCallback(
    (pro: boolean) => {
      const now = Math.max(since, Date.now())
      const every = Object.values(entries)
      const all = Object.values(reminders)
      const drivers = withOwnBudi(Object.values(people), own).sort((a, b) => a.sort - b.sort)
      const moments = widgetMoments(now)
      // A quota only looks at its own month, and none of these is before this one.
      const [monthStart] = monthRange(monthOf(now))
      const recent = every.filter((e) => e.at >= monthStart)
      const quotas = new Map(
        drivers
          .filter((p) => p.budi)
          .map((p) => [
            p.id,
            moments.map((at) =>
              quotaState(wholeDriver(p, drivers, at), recent, reference.budi95.quota, at),
            ),
          ]),
      )
      const snapshot = widgetSnapshot(
        {
          current: currentId,
          prefs,
          prices,
          parked: spot && vehicles.some((v) => v.id === spot.vehicleId) ? spot : null,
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
      )
      const files: Record<string, string> = {}
      const pictures: Record<string, VehiclePictures> = {}
      for (const { id } of vehicles) {
        const mine: VehiclePictures = {}
        for (const view of ['side', 'turned', 'top'] as const) {
          const name = drawn[id]?.[view]?.name
          if (!name) continue
          mine[view] = name
          files[name] = pictureFile(view, name).uri
        }
        pictures[id] = mine
      }
      return { document: widgetDocument(snapshot, { prefs, pro, pictures }), files }
    },
    [
      vehicles,
      currentId,
      entries,
      reminders,
      people,
      reference,
      prices,
      since,
      words,
      prefs,
      spot,
      drawn,
      own,
    ],
  )
}

/**
 * Leaves the widgets a fresh week ahead whenever something changes, a few seconds
 * after it stops changing, or as the app is left. Mounted once, for the whole app.
 */
export function useWidgets(): void {
  const vehicles = useVehicles()
  const { ready } = useSyncStatus()
  const pro = useWidgetsPro()
  const make = useWidgetDocument()
  const { car } = useWidgetPrefs()
  const [current] = useCurrentVehicle()
  const first = car.vehicle ?? current?.id
  // The one being looked at does not wait for the others.
  const inOrder = useMemo(
    () => [...vehicles].sort((a, b) => Number(b.id === first) - Number(a.id === first)),
    [vehicles, first],
  )
  useDrawnVehicles(inOrder, car.turn)
  const empty = vehicles.length === 0
  useEffect(() => {
    // Before the first sync an empty garage only means it has not arrived yet.
    if (!ready && empty) return
    return soon(() => {
      const { document, files } = make(pro)
      publishWidgets(document, files)
    })
  }, [make, pro, ready, empty])
}
