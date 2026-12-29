import { careJobs } from '@kete/data'
import {
  type CareItem,
  type EntryOf,
  formatAmount,
  formatKm,
  formatRm,
  formatRmShort,
  newId,
  notOn,
  type Reminder,
  remindersOf,
  SERVICE,
  type Vehicle,
} from '@kete/shared'
import { useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { jobsFor, useTable } from '@/data'
import { jobIcon } from '@/features/care/CareCard'
import type { Draft } from '@/features/log/draft'
import { FormBar } from '@/features/log/FormBar'
import { AmountSheet, PaidCard } from '@/features/log/Paid'
import { OdometerRow, PhotoRow, PlaceRow, Refused, WhenRow } from '@/features/log/parts'
import { useFinish } from '@/features/log/useFinish'
import { useLogForm, useLogTarget } from '@/features/log/useLogForm'
import { NoVehicle } from '@/features/NoVehicle'
import { useWords } from '@/features/words'
import {
  Button,
  Card,
  Icon,
  OptionTile,
  Row,
  Rows,
  Screen,
  Segmented,
  Text,
  TileGrid,
  Toggle,
} from '@/ui'

/** What most people come here for, so nobody reads a list of thirty. */
const FIRST: Record<'car' | 'ev' | 'motorcycle', readonly string[]> = {
  car: [
    SERVICE,
    'engine_oil',
    'tyres',
    'battery',
    'brake_pads',
    'aircon',
    'wipers',
    'alignment',
    'cabin_filter',
  ],
  ev: [
    SERVICE,
    'tyres',
    'tyre_rotation',
    'cabin_filter',
    'battery',
    'brake_pads',
    'brake_fluid',
    'wipers',
    'alignment',
  ],
  motorcycle: [
    SERVICE,
    'engine_oil',
    'chain_lube',
    'chain_set',
    'brake_pads_front',
    'brake_pads_rear',
    'tyre_rear',
    'tyre_front',
    'battery',
  ],
}

export default function CareRoute() {
  const target = useLogTarget()
  const existing = target.existing?.kind === 'care' ? target.existing : null
  if (!target.vehicle) return <NoVehicle />
  return (
    <CareForm key={target.vehicle.id} {...target} vehicle={target.vehicle} existing={existing} />
  )
}

function CareForm({
  vehicle,
  setVehicle,
  existing,
  draft,
}: {
  vehicle: Vehicle
  setVehicle: (vehicle: Vehicle) => void
  existing: EntryOf<'care'> | null
  draft: Draft
}) {
  const { t } = useTranslation()
  const words = useWords()
  const params = useLocalSearchParams<{ item?: string }>()
  const finish = useFinish(existing !== null)
  const form = useLogForm({ vehicle, existing, draft, poi: 'workshop', kinds: ['care'] })
  const reminders = useTable('reminder')
  const jobs = useMemo(() => {
    const none = notOn(vehicle)
    return jobsFor(vehicle)
      .map((j) => j.id)
      .filter((id) => !none.has(id))
  }, [vehicle])
  const first =
    FIRST[vehicle.kind === 'motorcycle' ? 'motorcycle' : vehicle.power === 'ev' ? 'ev' : 'car']

  const [items, setItems] = useState<CareItem[]>(() => {
    if (existing) return existing.detail.items
    if (draft.items?.length) return draft.items
    return params.item ? [{ id: params.item }] : []
  })
  const [all, setAll] = useState(false)
  const [by, setBy] = useState<'workshop' | 'me'>(existing?.detail.by ?? 'workshop')
  const [total, setTotal] = useState<number | null>(
    existing?.amount_sen ?? draft.amount_sen ?? null,
  )
  const [pricing, setPricing] = useState<number | null>(null)
  const [each, setEach] = useState(items.some((i) => i.cost_sen !== undefined))
  const [remind, setRemind] = useState(true)

  const known = items.reduce((sum, i) => sum + (i.cost_sen ?? 0), 0)
  // Typing the parts fills in the total. Typing a total leaves the rest as labour.
  const paid = total ?? known
  const labour = total !== null && known > 0 && total > known ? total - known : null

  const toggle = (id: string) =>
    setItems((list) =>
      list.some((i) => i.id === id) ? list.filter((i) => i.id !== id) : [...list, { id }],
    )
  const shown = [
    ...first.filter((id) => id === SERVICE || jobs.includes(id)),
    ...items.map((i) => i.id).filter((id) => !first.includes(id)),
    ...(all ? [...jobs.filter((id) => !first.includes(id)), 'other'] : []),
  ].filter((id, i, list) => list.indexOf(id) === i)

  const usual = (id: string) => {
    const job = careJobs.find((j) => j.id === id)
    return vehicle.kind === 'motorcycle' ? job?.motorcycle : job?.car
  }
  const mine = remindersOf(vehicle, Object.values(reminders))
  const oil = items.some((i) => [SERVICE, 'engine_oil', 'oil_filter'].includes(i.id))
  const service = mine.find((r) => r.item === SERVICE)
  /** What doing these starts counting: jobs with a usual interval that nothing watches yet. */
  const toWatch = items
    .filter(
      (i) =>
        jobs.includes(i.id) &&
        !mine.some((r) => r.item === i.id) &&
        !(oil && service && ['engine_oil', 'oil_filter'].includes(i.id)),
    )
    .map((i) => ({ id: i.id, every: usual(i.id) }))
    .filter((i) => i.every?.km || i.every?.months)
  const shownInterval =
    oil && service
      ? { km: service.every_km, months: service.every_months }
      : (mine.find((r) => r.item === items[0]?.id) &&
          (() => {
            const r = mine.find((x) => x.item === items[0]?.id) as Reminder
            return { km: r.every_km, months: r.every_months }
          })()) ||
        (toWatch[0]?.every
          ? { km: toWatch[0].every.km ?? null, months: toWatch[0].every.months ?? null }
          : null)
  const interval = shownInterval
    ? shownInterval.km && shownInterval.months
      ? t('log.remindBoth', {
          km: formatKm(shownInterval.km),
          months: t('months', { count: shownInterval.months }),
        })
      : shownInterval.km
        ? t('km', { km: formatKm(shownInterval.km) })
        : shownInterval.months
          ? t('months', { count: shownInterval.months })
          : null
    : null

  const made = () => {
    const { service_km: milestone, ...before } = existing?.detail ?? {}
    const entry = form.build(
      paid,
      {
        ...before,
        items,
        by,
        ...(labour !== null && by === 'workshop' ? { labour_sen: labour } : {}),
      },
      'care',
    )
    if (entry.kind !== 'care' || !oil || vehicle.kind !== 'car') return entry
    // The service it was, by the round number on the workshop's own list. One already on
    // the entry stands until the work or the odometer is corrected.
    const every = service?.every_km
    const km =
      milestone !== undefined && entry.odo_km === existing?.odo_km
        ? milestone
        : every
          ? Math.round((entry.odo_km ?? form.expected) / every) * every
          : 0
    if (km > 0) entry.detail = { ...entry.detail, service_km: km }
    return entry
  }
  const wrong = form.refused(made())
  const save = () => {
    const entry = made()
    const watch = remind && !existing ? toWatch : []
    const saved = form.save(
      entry,
      watch.map((w) => ({
        table: 'reminder' as const,
        put: {
          id: newId(),
          garage_id: vehicle.garage_id,
          vehicle_id: vehicle.id,
          item: w.id,
          title: null,
          every_km: w.every?.km ?? null,
          every_months: w.every?.months ?? null,
          last_km: null,
          last_on: null,
          enabled: true,
          snoozed_until: null,
        } satisfies Reminder,
      })),
    )
    if (saved) finish(entry)
  }
  const priced = pricing === null ? null : items[pricing]
  return (
    <Screen
      bar={<FormBar vehicle={vehicle} setVehicle={setVehicle} existing={existing} />}
      footer={
        <Button
          title={paid > 0 ? t('log.saveAmount', { amount: formatRm(paid) }) : t('save')}
          disabled={items.length === 0 || wrong !== null}
          onPress={save}
        />
      }
    >
      <Text variant="title" accessibilityRole="header" style={{ paddingVertical: 4 }}>
        {t('log.whatDone')}
      </Text>
      <TileGrid>
        {shown.map((id) => {
          const item = items.find((i) => i.id === id)
          return (
            <OptionTile
              key={id}
              title={words.job(id)}
              detail={item?.cost_sen !== undefined ? formatRmShort(item.cost_sen) : null}
              icon={jobIcon(id)}
              on={Boolean(item)}
              onPress={() => toggle(id)}
            />
          )
        })}
      </TileGrid>
      {all ? null : (
        <Button look="quiet" size="md" title={t('log.allJobs')} onPress={() => setAll(true)} />
      )}
      <Segmented
        value={by}
        onChange={setBy}
        options={[
          { value: 'workshop', title: t('log.workshop') },
          { value: 'me', title: t('log.me') },
        ]}
      />
      <PaidCard value={paid} onChange={setTotal} max={3_000} major={50} step={5} />
      <Refused field={wrong} />
      {items.length ? (
        <Card className="py-1">
          <Row
            title={t('log.itemCost')}
            detail={each ? null : t('optional')}
            onPress={() => setEach(!each)}
            end={<Icon name={each ? 'caret-up-bold' : 'caret-down-bold'} size={18} tone="ink3" />}
          />
          {each
            ? items.map((item, i) => (
                <Row
                  // biome-ignore lint/suspicious/noArrayIndexKey: an invoice can list one part twice
                  key={`${item.id}${i}`}
                  title={item.name ?? words.job(item.id)}
                  end={
                    <Text variant="label" tone={item.cost_sen === undefined ? 'ink3' : 'ink'}>
                      {item.cost_sen === undefined ? t('add') : formatAmount(item.cost_sen)}
                    </Text>
                  }
                  onPress={() => setPricing(i)}
                />
              ))
            : null}
          {each && labour !== null ? (
            <Row
              title={t('log.labour')}
              end={<Text variant="label">{formatAmount(labour)}</Text>}
            />
          ) : null}
        </Card>
      ) : null}
      <Card className="py-1">
        <Rows>
          {by === 'me' ? null : (
            <PlaceRow
              place={form.place}
              onChange={form.setPlace}
              kind="workshop"
              usual={form.usual}
              here={form.here}
            />
          )}
          <OdometerRow
            value={form.odo}
            onChange={form.setOdo}
            readings={form.summary.readings}
            expected={form.expected}
            at={form.at}
          />
          <WhenRow at={form.at} onChange={form.setAt} />
          {interval ? (
            <Row
              start={
                <View className="h-10 w-10 items-center justify-center rounded-full bg-inset">
                  <Icon name="bell-fill" size={21} />
                </View>
              }
              title={interval}
              detail={t('log.remind')}
              end={
                toWatch.length && !existing ? (
                  <Toggle on={remind} onChange={setRemind} label={t('care.remind')} />
                ) : null
              }
            />
          ) : null}
          <PhotoRow garage={vehicle.garage_id} media={form.media} onChange={form.setMedia} />
        </Rows>
      </Card>
      <AmountSheet
        open={pricing !== null}
        onClose={() => setPricing(null)}
        title={priced ? (priced.name ?? words.job(priced.id)) : ''}
        value={priced?.cost_sen ?? 0}
        onChange={(cost_sen) =>
          setItems((list) => list.map((i, at) => (at === pricing ? { ...i, cost_sen } : i)))
        }
      />
    </Screen>
  )
}
