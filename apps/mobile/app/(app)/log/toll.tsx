import { cityTolls } from '@kete/data'
import {
  distanceKm,
  type Entry,
  type EntryOf,
  formatAmount,
  formatRm,
  type Vehicle,
} from '@kete/shared'
import { useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useEntries } from '@/data'
import type { Draft } from '@/features/log/draft'
import { FormBar } from '@/features/log/FormBar'
import { PaidCard } from '@/features/log/Paid'
import { PhotoRow, Refused, WhenRow } from '@/features/log/parts'
import { useFinish } from '@/features/log/useFinish'
import { useLogForm, useLogTarget } from '@/features/log/useLogForm'
import { NoVehicle } from '@/features/NoVehicle'
import { useLocation } from '@/lib/location'
import { Button, Card, Field, Icon, Row, Rows, Screen, Section, Segmented, Text, Tile } from '@/ui'

type Kind = 'toll' | 'parking'

export default function TollRoute() {
  const target = useLogTarget()
  const { existing } = target
  if (!target.vehicle) return <NoVehicle />
  return (
    <TollForm
      key={target.vehicle.id}
      {...target}
      vehicle={target.vehicle}
      existing={existing?.kind === 'toll' || existing?.kind === 'parking' ? existing : null}
    />
  )
}

const label = (entry: Entry) =>
  entry.kind === 'toll'
    ? [entry.detail.from, entry.detail.to].filter(Boolean).join(' – ') || (entry.place_name ?? '')
    : (entry.place_name ?? '')

function TollForm({
  vehicle,
  setVehicle,
  existing,
  draft,
}: {
  vehicle: Vehicle
  setVehicle: (vehicle: Vehicle) => void
  existing: EntryOf<'toll'> | EntryOf<'parking'> | null
  draft: Draft
}) {
  const { t } = useTranslation()
  const params = useLocalSearchParams<{ kind?: Kind }>()
  const finish = useFinish(existing !== null)
  const { position } = useLocation()
  const [kind, setKind] = useState<Kind>(
    existing?.kind ??
      (draft.kind === 'parking'
        ? 'parking'
        : (params.kind ?? (vehicle.kind === 'motorcycle' ? 'parking' : 'toll'))),
  )
  const form = useLogForm<Kind>({ vehicle, existing, draft, poi: null, kinds: [kind] })
  const entries = useEntries(vehicle.id)
  const [name, setName] = useState(existing ? label(existing) : (draft.place?.name ?? ''))
  const [amount, setAmount] = useState(existing?.amount_sen ?? draft.amount_sen ?? 0)

  // The same few tolls and car parks, over and over. One tap brings one back.
  const recent = useMemo(() => {
    const seen = new Map<string, { name: string; sen: number; count: number }>()
    for (const entry of entries) {
      if (entry.kind !== kind) continue
      const title = label(entry)
      const key = `${title}:${entry.amount_sen}`
      const kept = seen.get(key)
      if (kept) kept.count += 1
      else if (title) seen.set(key, { name: title, sen: entry.amount_sen, count: 1 })
    }
    return [...seen.values()].sort((a, b) => b.count - a.count).slice(0, 4)
  }, [entries, kind])
  const plazas = useMemo(() => {
    const typed = name.trim().toLowerCase()
    const pool =
      typed.length >= 2 ? cityTolls.filter((x) => x.name.toLowerCase().includes(typed)) : cityTolls
    return (
      position ? [...pool].sort((a, b) => distanceKm(position, a) - distanceKm(position, b)) : pool
    ).slice(0, 6)
  }, [position, name])

  const pick = (next: { name: string; sen: number }) => {
    setName(next.name)
    setAmount(next.sen)
  }
  const made = () => {
    const place = name.trim()
      ? { id: null, name: name.trim(), brand: null, lat: null, lon: null }
      : null
    const base = form.build(amount, {}, kind)
    return {
      ...base,
      place_id: null,
      place_brand: null,
      place_name: place?.name ?? null,
      lat: null,
      lon: null,
    } as Entry
  }
  const wrong = form.refused(made())
  const save = () => {
    const entry = made()
    if (form.save(entry)) finish(entry)
  }
  return (
    <Screen
      keyboard
      bar={<FormBar vehicle={vehicle} setVehicle={setVehicle} existing={existing} />}
      footer={
        <Button
          title={amount > 0 ? t('log.saveAmount', { amount: formatRm(amount) }) : t('save')}
          disabled={amount <= 0 || wrong !== null}
          onPress={save}
        />
      }
    >
      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { value: 'toll', title: t('log.toll') },
          { value: 'parking', title: t('log.parking') },
        ]}
      />
      <PaidCard
        value={amount}
        onChange={setAmount}
        max={100}
        major={5}
        usual={kind === 'parking' ? [200, 300, 500, 1_000] : []}
      />
      <Refused field={wrong} />
      <Field
        label={t(kind === 'toll' ? 'log.tollFrom' : 'log.place')}
        placeholder={t(kind === 'toll' ? 'log.tollPlaceholder' : 'log.parkingPlaceholder')}
        value={name}
        onChangeText={setName}
        maxLength={80}
        returnKeyType="done"
      />
      {recent.length ? (
        <Section title={t('log.tollRecent')}>
          <Card className="py-1">
            <Rows>
              {recent.map((r) => (
                <Pick
                  key={`${r.name}${r.sen}`}
                  {...r}
                  parking={kind === 'parking'}
                  on={name === r.name && amount === r.sen}
                  onPress={() => pick(r)}
                />
              ))}
            </Rows>
          </Card>
        </Section>
      ) : null}
      {kind === 'toll' && plazas.length ? (
        <Section title={t('log.tollCity')}>
          <Card className="py-1">
            <Rows>
              {plazas.map((p) => (
                <Pick
                  key={p.id}
                  name={p.name}
                  sen={p.sen}
                  on={name === p.name}
                  onPress={() => pick(p)}
                />
              ))}
            </Rows>
          </Card>
        </Section>
      ) : null}
      <Card className="py-1">
        <Rows>
          <WhenRow at={form.at} onChange={form.setAt} />
          <PhotoRow garage={vehicle.garage_id} media={form.media} onChange={form.setMedia} />
        </Rows>
      </Card>
    </Screen>
  )
}

function Pick({
  name,
  sen,
  on,
  onPress,
  parking,
}: {
  parking?: boolean
  name: string
  sen: number
  on: boolean
  onPress: () => void
}) {
  return (
    <Row
      start={<Tile group="toll" icon={parking ? 'letter-circle-p-fill' : undefined} size={40} />}
      title={name}
      end={
        on ? (
          <Icon name="check-circle-fill" size={24} />
        ) : (
          <Text variant="label">{formatAmount(sen)}</Text>
        )
      }
      onPress={onPress}
    />
  )
}
