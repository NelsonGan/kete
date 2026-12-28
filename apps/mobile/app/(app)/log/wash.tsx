import { type EntryOf, formatRm, type Vehicle, WASH_TYPES, type WashType } from '@kete/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useEntries } from '@/data'
import type { Draft } from '@/features/log/draft'
import { FormBar } from '@/features/log/FormBar'
import { PaidCard } from '@/features/log/Paid'
import { PhotoRow, PlaceRow, Refused, WhenRow } from '@/features/log/parts'
import { useFinish } from '@/features/log/useFinish'
import { useLogForm, useLogTarget } from '@/features/log/useLogForm'
import { NoVehicle } from '@/features/NoVehicle'
import { groupTile } from '@/theme'
import {
  Button,
  Card,
  Chip,
  ChipWrap,
  type IconName,
  OptionTile,
  Rows,
  Screen,
  Segmented,
  TileGrid,
} from '@/ui'

const TYPES: Record<Exclude<WashType, 'home'>, IconName> = {
  hand: 'hand-soap-fill',
  snow: 'cloud-snow-fill',
  machine: 'garage-fill',
  jet: 'shower-fill',
  mobile: 'van-fill',
  detailing: 'sparkle-fill',
}
const EXTRAS = ['vacuum', 'tyre_shine', 'wax', 'engine', 'underbody', 'interior'] as const

export default function WashRoute() {
  const target = useLogTarget()
  const existing = target.existing?.kind === 'wash' ? target.existing : null
  if (!target.vehicle) return <NoVehicle />
  return (
    <WashForm key={target.vehicle.id} {...target} vehicle={target.vehicle} existing={existing} />
  )
}

function WashForm({
  vehicle,
  setVehicle,
  existing,
  draft,
}: {
  vehicle: Vehicle
  setVehicle: (vehicle: Vehicle) => void
  existing: EntryOf<'wash'> | null
  draft: Draft
}) {
  const { t } = useTranslation()
  const finish = useFinish(existing !== null)
  const form = useLogForm({
    vehicle,
    existing,
    draft,
    poi: 'wash',
    kinds: ['wash'],
    assumeUsual: true,
  })
  const past = useEntries(vehicle.id).filter(
    (e): e is EntryOf<'wash'> => e.kind === 'wash' && e.id !== existing?.id,
  )
  const last = past.find((e) => e.detail.by === 'someone')
  const said = WASH_TYPES.find((w) => w === draft.wash_type)

  const [by, setBy] = useState<'someone' | 'me'>(
    existing?.detail.by ?? (said === 'home' ? 'me' : 'someone'),
  )
  const [type, setType] = useState<WashType>(
    existing?.detail.type ?? said ?? last?.detail.type ?? 'hand',
  )
  const [amount, setAmount] = useState(
    existing?.amount_sen ??
      draft.amount_sen ??
      last?.amount_sen ??
      (vehicle.kind === 'motorcycle' ? 800 : 1_500),
  )
  const [extras, setExtras] = useState<string[]>(
    existing?.detail.extras ?? last?.detail.extras ?? [],
  )
  const mine = by === 'me'
  const paid = mine ? 0 : amount

  const made = () => {
    const entry = form.build(
      paid,
      { ...existing?.detail, by, extras, type: mine ? 'home' : type === 'home' ? 'hand' : type },
      'wash',
    )
    return mine
      ? { ...entry, place_id: null, place_name: null, place_brand: null, lat: null, lon: null }
      : entry
  }
  const wrong = form.refused(made())
  const save = () => {
    const entry = made()
    if (form.save(entry)) finish(entry.id)
  }
  return (
    <Screen
      bar={<FormBar vehicle={vehicle} setVehicle={setVehicle} existing={existing} />}
      footer={
        <Button
          title={mine ? t('save') : t('log.saveAmount', { amount: formatRm(paid) })}
          disabled={wrong !== null}
          onPress={save}
        />
      }
    >
      <Segmented
        value={by}
        onChange={setBy}
        options={[
          { value: 'someone', title: t('log.someone') },
          { value: 'me', title: t('log.me') },
        ]}
      />
      {mine ? null : (
        <>
          <TileGrid>
            {(Object.keys(TYPES) as Exclude<WashType, 'home'>[]).map((w) => (
              <OptionTile
                key={w}
                title={t(`washes.${w}`)}
                icon={TYPES[w]}
                on={type === w}
                accent={groupTile.wash}
                onPress={() => setType(w)}
              />
            ))}
          </TileGrid>
          <PaidCard
            value={amount}
            onChange={setAmount}
            max={type === 'detailing' ? 1_000 : 150}
            major={5}
          />
        </>
      )}
      <Refused field={wrong} />
      <ChipWrap>
        {EXTRAS.map((extra) => (
          <Chip
            key={extra}
            title={t(`extras.${extra}`)}
            on={extras.includes(extra)}
            ticked
            onPress={() =>
              setExtras((x) => (x.includes(extra) ? x.filter((e) => e !== extra) : [...x, extra]))
            }
          />
        ))}
      </ChipWrap>
      <Card className="py-1">
        <Rows>
          {mine ? null : (
            <PlaceRow
              place={form.place}
              onChange={form.setPlace}
              kind="wash"
              usual={form.usual}
              here={form.here}
            />
          )}
          <WhenRow at={form.at} onChange={form.setAt} />
          <PhotoRow garage={vehicle.garage_id} media={form.media} onChange={form.setMedia} />
        </Rows>
      </Card>
    </Screen>
  )
}
