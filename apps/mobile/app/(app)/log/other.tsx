import { type EntryOf, formatRm, type OtherDetail, type Vehicle } from '@kete/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Draft } from '@/features/log/draft'
import { FormBar } from '@/features/log/FormBar'
import { PaidCard } from '@/features/log/Paid'
import { PhotoRow, Refused, WhenRow } from '@/features/log/parts'
import { useFinish } from '@/features/log/useFinish'
import { useLogForm, useLogTarget } from '@/features/log/useLogForm'
import { NoVehicle } from '@/features/NoVehicle'
import { Button, Card, Field, type IconName, OptionTile, Rows, Screen, TileGrid } from '@/ui'

type Type = OtherDetail['type']
const TYPES: Record<Type, IconName> = {
  loan: 'bank-fill',
  accessory: 'sparkle-fill',
  fine: 'warning-octagon-fill',
  other: 'tag-fill',
}

export default function OtherRoute() {
  const target = useLogTarget()
  const existing = target.existing?.kind === 'other' ? target.existing : null
  if (!target.vehicle) return <NoVehicle />
  return (
    <OtherForm key={target.vehicle.id} {...target} vehicle={target.vehicle} existing={existing} />
  )
}

function OtherForm({
  vehicle,
  setVehicle,
  existing,
  draft,
}: {
  vehicle: Vehicle
  setVehicle: (vehicle: Vehicle) => void
  existing: EntryOf<'other'> | null
  draft: Draft
}) {
  const { t } = useTranslation()
  const finish = useFinish(existing !== null)
  const form = useLogForm({ vehicle, existing, draft, poi: null, kinds: ['other'] })
  const [type, setType] = useState<Type>(existing?.detail.type ?? 'other')
  const [label, setLabel] = useState(existing?.detail.label ?? draft.place?.name ?? '')
  const [amount, setAmount] = useState(existing?.amount_sen ?? draft.amount_sen ?? 0)
  const made = () =>
    form.build(amount, { type, ...(label.trim() ? { label: label.trim() } : {}) }, 'other')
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
      <TileGrid columns={2}>
        {(Object.keys(TYPES) as Type[]).map((x) => (
          <OptionTile
            key={x}
            title={t(`log.otherTypes.${x}`)}
            icon={TYPES[x]}
            on={type === x}
            onPress={() => setType(x)}
          />
        ))}
      </TileGrid>
      <PaidCard value={amount} onChange={setAmount} max={5_000} major={100} step={10} />
      <Refused field={wrong} />
      <Field
        label={t('log.otherPlaceholder')}
        value={label}
        onChangeText={setLabel}
        maxLength={80}
        returnKeyType="done"
      />
      <Card className="py-1">
        <Rows>
          <WhenRow at={form.at} onChange={form.setAt} />
          <PhotoRow garage={vehicle.garage_id} media={form.media} onChange={form.setMedia} />
        </Rows>
      </Card>
    </Screen>
  )
}
