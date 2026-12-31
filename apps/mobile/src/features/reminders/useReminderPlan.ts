import {
  dateOf,
  daysBetween,
  eachDriver,
  formatKm,
  formatLitres,
  monthOf,
  planReminders,
  quotaState,
  summarise,
  TRIAL_NOTICE_DAYS,
  trialNotice,
  wholeDriver,
  withOwnBudi,
} from '@kete/shared'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAccount, useOwnGarage, useReference, useTable, useVehicles } from '@/data'
import { claimed, useNow } from '@/data/summary'
import { useWords } from '@/features/words'
import { longDate } from '@/lib/dates'
import { type Message, onAllowed, replacePlan } from '@/lib/notify'
import { proScreen } from '@/lib/pro'
import { fillContextOf, saveFillContexts } from '../insights/fill'
import { useChoices } from './choices'
import { useRecap } from './useRecap'

const LOW_SHARE = 0.15

/**
 * Works the next year of reminders out again whenever something changes, a few
 * seconds after it stops changing. Mounted once, for the whole app.
 */
export function useReminderPlan(): void {
  const { t } = useTranslation()
  const words = useWords()
  const vehicles = useVehicles()
  const entries = useTable('entry')
  const reminders = useTable('reminder')
  const people = useTable('person')
  const own = useOwnGarage()?.id ?? null
  const { reference } = useReference()
  const choices = useChoices()
  const since = useNow()

  const recap = useRecap()
  const { data: account } = useAccount()
  const known = account !== undefined
  const subscription = account?.subscription
  // Allowed just now: what was planned before could not be booked.
  const [allowed, setAllowed] = useState(0)
  useEffect(() => onAllowed(() => setAllowed((n) => n + 1)), [])

  // biome-ignore lint/correctness/useExhaustiveDependencies: `allowed` counts the times to plan again.
  useEffect(() => {
    const timer = setTimeout(() => {
      const now = Math.max(since, Date.now())
      const every = Object.values(entries)
      const all = Object.values(reminders)
      const byVehicle = vehicles.map((vehicle) => {
        const summary = summarise({
          vehicle,
          entries: every.filter((e) => e.vehicle_id === vehicle.id),
          reminders: all,
          now,
          claimed: claimed(vehicle),
        })
        const last = summary.readings.at(-1)?.at ?? vehicle.start_at
        return {
          vehicle,
          summary,
          care: summary.care,
          readingAge: daysBetween(dateOf(last), dateOf(now)),
          odo: summary.odo.km,
        }
      })
      const everybody = withOwnBudi(Object.values(people), own)
      const quotas = eachDriver(everybody, own)
        .filter((p) => p.budi)
        .map((person) => {
          const state = quotaState(
            wholeDriver(person, everybody, now),
            every,
            reference.budi95.quota,
            now,
          )
          return {
            personId: person.id,
            quotaMl: state.quotaMl,
            resetsOn: state.resetsOn,
            low: state.leftMl < state.quotaMl * LOW_SHARE,
          }
        })
      saveFillContexts(
        byVehicle.flatMap(({ vehicle, summary }) => {
          const driver =
            everybody.find((p) => p.id === vehicle.person_id) ??
            everybody.find((p) => p.budi) ??
            null
          const quota = driver?.budi
            ? quotaState(wholeDriver(driver, everybody, now), every, reference.budi95.quota, now)
            : null
          return fillContextOf(vehicle, summary, quota) ?? []
        }),
      )
      const month = monthOf(now)
      const spent =
        vehicles.length > 0 && every.some((e) => e.amount_sen > 0 && monthOf(e.at) === month)
      const plan = planReminders({ now, vehicles: byVehicle, quotas, spent, choices })
      const messages = plan.flatMap((p): Message[] => {
        const base = { id: `${p.date}:${p.kind}`, at: p.at }
        if (p.kind === 'recap') {
          return [
            {
              ...base,
              ...recap(byVehicle, every, p.month, p.quotaMl),
              url: `/month?month=${p.month}`,
            },
          ]
        }
        if (p.kind === 'quota') {
          return [
            {
              ...base,
              title: t('push.quota', { litres: formatLitres(p.quotaMl) }),
              body: t('push.quotaBody'),
              url: '/quota',
            },
          ]
        }
        const found = byVehicle.find((v) => v.vehicle.id === p.vehicleId)
        if (!found) return []
        const { plate } = found.vehicle
        switch (p.kind) {
          case 'care': {
            const status = found.care.find((c) => c.reminder.id === p.reminderId)
            if (!status) return []
            return [
              {
                ...base,
                title: t('push.care', { job: words.care(status), when: words.inDays(p.dueIn) }),
                body: t('push.careBody', { plate }),
                url: `/care?vehicle=${p.vehicleId}`,
              },
            ]
          }
          case 'cover_renew':
            return [
              {
                ...base,
                title: t('push.coverRenew', { plate }),
                body: t('push.coverRenewBody', {
                  what: t(p.what === 'insurance' ? 'log.insurance' : 'log.roadTax'),
                  date: longDate(p.until),
                }),
                url: `/cover?vehicle=${p.vehicleId}`,
              },
            ]
          case 'cover_soon':
            return [
              {
                ...base,
                title: t('push.coverSoon', {
                  what: t(p.what === 'insurance' ? 'log.insurance' : 'log.roadTax'),
                  when: words.inDays(p.dueIn),
                }),
                body: t('push.coverSoonBody', { plate }),
                url: `/cover?vehicle=${p.vehicleId}`,
              },
            ]
          default:
            return [
              {
                ...base,
                title: t('push.odometer'),
                body: t('push.odometerBody', { plate, km: formatKm(found.odo) }),
                url: `/log/odometer?vehicle=${p.vehicleId}`,
              },
            ]
        }
      })
      const trial = trialNotice(subscription, now)
      if (trial) {
        messages.unshift({
          id: 'trial',
          at: trial.at,
          title: t('push.trial', { when: words.inDays(TRIAL_NOTICE_DAYS) }),
          body: t('push.trialBody', { date: longDate(trial.endsOn) }),
          url: proScreen('trial'),
        })
      }
      // With no answer about the account yet, one that is booked may still be right.
      void replacePlan(messages, known ? [] : ['trial'])
    }, 4_000)
    return () => clearTimeout(timer)
  }, [
    vehicles,
    entries,
    reminders,
    people,
    reference,
    choices,
    since,
    t,
    words,
    recap,
    own,
    known,
    subscription,
    allowed,
  ])
}
