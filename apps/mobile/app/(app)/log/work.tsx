import { claimRate, type EntryOf, formatKm, formatRm, isWork, type Vehicle } from '@kete/shared'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useEntries } from '@/data'
import { recentTrips, tripName, useUsualDriver } from '@/features/claims/trips'
import type { Draft } from '@/features/log/draft'
import { FormBar } from '@/features/log/FormBar'
import { AmountSheet } from '@/features/log/Paid'
import { PersonRow } from '@/features/log/PersonRow'
import { Dot, PhotoRow, Refused, WhenRow } from '@/features/log/parts'
import { useFinish } from '@/features/log/useFinish'
import { useLogForm, useLogTarget } from '@/features/log/useLogForm'
import { NoVehicle } from '@/features/NoVehicle'
import { Button, Card, Chip, ChipScroll, Field, Num, Row, Rows, Ruler, Screen, Text } from '@/ui'

export default function WorkRoute() {
  const target = useLogTarget()
  const existing = target.existing?.kind === 'work' ? target.existing : null
  if (!target.vehicle) return <NoVehicle />
  return (
    <WorkForm key={target.vehicle.id} {...target} vehicle={target.vehicle} existing={existing} />
  )
}

/** A drive for work: how far, and what else to claim. A trip made before fills the lot in. */
function WorkForm({
  vehicle,
  setVehicle,
  existing,
  draft,
}: {
  vehicle: Vehicle
  setVehicle: (vehicle: Vehicle) => void
  existing: EntryOf<'work'> | null
  draft: Draft
}) {
  const { t } = useTranslation()
  const finish = useFinish(existing !== null)
  const entries = useEntries(vehicle.id)
  const form = useLogForm({ vehicle, existing, draft, poi: null, kinds: ['work'] })
  const usual = useUsualDriver(vehicle)
  const recent = useMemo(() => recentTrips(entries.filter(isWork)), [entries])
  const was = existing?.detail
  const [from, setFrom] = useState(was?.from ?? '')
  const [to, setTo] = useState(was?.to ?? '')
  const [purpose, setPurpose] = useState(was?.purpose ?? '')
  const [km, setKm] = useState(was?.km ?? 0)
  const [extras, setExtras] = useState(was?.extras_sen ?? 0)
  const [rate, setRate] = useState(existing ? (was?.rate_sen ?? null) : claimRate(vehicle, entries))
  const [sheet, setSheet] = useState<'rate' | 'extras' | null>(null)
  const total = Math.round(km * (rate ?? 0)) + extras

  const made = () => {
    const text = (key: 'from' | 'to' | 'purpose', value: string) =>
      value.trim() ? { [key]: value.trim() } : {}
    return form.build(
      0,
      {
        km,
        rate_sen: rate,
        ...(extras > 0 ? { extras_sen: extras } : {}),
        ...text('from', from),
        ...text('to', to),
        ...text('purpose', purpose),
      },
      'work',
    )
  }
  const wrong = form.refused(made())
  const save = () => {
    const entry = made()
    // The rate is the employer's, so it is asked for once. Fixing an old trip leaves it alone.
    const keep = !existing && rate !== null && rate !== vehicle.claim_sen
    const also = keep ? [{ table: 'vehicle' as const, put: { ...vehicle, claim_sen: rate } }] : []
    if (form.save(entry, also)) finish(entry.id)
  }
  return (
    <Screen
      keyboard
      bar={<FormBar vehicle={vehicle} setVehicle={setVehicle} existing={existing} />}
      footer={
        <Button
          title={total > 0 ? t('claims.save', { amount: formatRm(total) }) : t('save')}
          disabled={km <= 0 || wrong !== null}
          onPress={save}
        />
      }
    >
      {!existing && recent.length ? (
        <ChipScroll>
          {recent.map((trip) => (
            <Chip
              key={trip.id}
              title={`${tripName(trip) ?? t('kinds.work')}, ${formatKm(trip.detail.km)} km`}
              onPress={() => {
                setFrom(trip.detail.from ?? '')
                setTo(trip.detail.to ?? '')
                setPurpose(trip.detail.purpose ?? '')
                setKm(trip.detail.km)
                setExtras(trip.detail.extras_sen ?? 0)
              }}
            />
          ))}
        </ChipScroll>
      ) : null}
      <Card className="gap-2 pb-4">
        <View className="flex-row items-center justify-between">
          <Text variant="label">{t('claims.distance')}</Text>
          <Num variant="title" value={formatKm(km)} unit="km" />
        </View>
        <Ruler
          label={t('claims.distance')}
          value={km}
          max={1_000}
          onChange={setKm}
          format={formatKm}
        />
      </Card>
      <Refused field={wrong} />
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Field label={t('claims.from')} value={from} onChangeText={setFrom} maxLength={80} />
        </View>
        <View className="flex-1">
          <Field label={t('claims.to')} value={to} onChangeText={setTo} maxLength={80} />
        </View>
      </View>
      <Field
        label={t('claims.purpose')}
        value={purpose}
        onChangeText={setPurpose}
        maxLength={120}
        returnKeyType="done"
      />
      <Card className="py-1">
        <Rows>
          <Row
            start={<Dot icon="coins-fill" />}
            title={rate === null ? t('claims.addRate') : t('claims.rate', { rate: formatRm(rate) })}
            detail={t('claims.rateDetail')}
            chevron
            onPress={() => setSheet('rate')}
          />
          <Row
            start={<Dot icon="letter-circle-p-fill" />}
            title={extras > 0 ? formatRm(extras) : t('claims.addExtras')}
            detail={extras > 0 ? t('claims.extras') : t('optional')}
            chevron
            onPress={() => setSheet('extras')}
          />
          {form.people.length > 1 ? (
            <PersonRow
              people={form.people}
              value={form.person ?? usual}
              title={t('claims.driver')}
              nobody={null}
              onChange={form.setPerson}
            />
          ) : null}
          <WhenRow at={form.at} onChange={form.setAt} />
          <PhotoRow garage={vehicle.garage_id} media={form.media} onChange={form.setMedia} />
        </Rows>
      </Card>
      <AmountSheet
        open={sheet === 'rate'}
        onClose={() => setSheet(null)}
        value={rate ?? 0}
        onChange={(sen) => setRate(sen > 0 ? sen : null)}
        title={t('claims.rateDetail')}
        maxDigits={2}
      />
      <AmountSheet
        open={sheet === 'extras'}
        onClose={() => setSheet(null)}
        value={extras}
        onChange={setExtras}
        title={t('claims.extras')}
      />
    </Screen>
  )
}
