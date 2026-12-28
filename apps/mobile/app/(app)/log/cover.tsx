import { type EntryOf, formatRm, nextNcd, roadTaxSen, type Vehicle } from '@kete/shared'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useActions, useReference } from '@/data'
import { DateRow, nextExpiry } from '@/features/log/DateSheet'
import type { Draft } from '@/features/log/draft'
import { FormBar } from '@/features/log/FormBar'
import { PaidCard } from '@/features/log/Paid'
import { PhotoRow, WhenRow } from '@/features/log/parts'
import { useFinish } from '@/features/log/useFinish'
import { useLogForm, useLogTarget } from '@/features/log/useLogForm'
import { Button, Card, Chip, ChipWrap, Field, Rows, Screen, Section, Segmented, TopBar } from '@/ui'

type Type = 'insurance' | 'road_tax'

export default function CoverRoute() {
  const target = useLogTarget()
  const existing = target.existing?.kind === 'cover' ? target.existing : null
  if (!target.vehicle) return <Screen bar={<TopBar close />} />
  return (
    <CoverForm key={target.vehicle.id} {...target} vehicle={target.vehicle} existing={existing} />
  )
}

function CoverForm({
  vehicle,
  setVehicle,
  existing,
  draft,
}: {
  vehicle: Vehicle
  setVehicle: (vehicle: Vehicle) => void
  existing: EntryOf<'cover'> | null
  draft: Draft
}) {
  const { t } = useTranslation()
  const params = useLocalSearchParams<{ type?: Type }>()
  const { reference } = useReference()
  const { saveEntry } = useActions()
  const finish = useFinish(existing !== null)
  const form = useLogForm({ vehicle, existing, draft, poi: null, kinds: ['cover'] })
  const [type, setType] = useState<Type>(
    existing?.detail.type ?? draft.cover_type ?? params.type ?? 'insurance',
  )
  const field = type === 'insurance' ? 'insurance_until' : 'road_tax_until'
  const [until, setUntil] = useState<string | null>(existing?.detail.until ?? draft.until ?? null)
  const [amount, setAmount] = useState<number | null>(
    existing?.amount_sen ?? draft.amount_sen ?? null,
  )
  const [insurer, setInsurer] = useState(existing?.detail.insurer ?? vehicle.insurer ?? '')
  const steps = reference.ncd[vehicle.kind]
  const [ncd, setNcd] = useState<number | null>(
    existing?.detail.ncd_percent ??
      (vehicle.ncd_percent === null ? null : nextNcd(steps, vehicle.ncd_percent)),
  )
  const date = until ?? nextExpiry(vehicle[field])
  const paid = amount ?? (type === 'road_tax' ? (roadTaxSen(vehicle, reference.roadTax) ?? 0) : 0)

  const save = () => {
    const insurance = type === 'insurance'
    const entry = form.build(
      paid,
      {
        type,
        until: date,
        ...(insurance && insurer.trim() ? { insurer: insurer.trim() } : {}),
        ...(insurance && ncd !== null ? { ncd_percent: ncd } : {}),
      },
      'cover',
    )
    // Only ever moves an expiry forward: logging an old renewal must not undo a new one.
    const newer = !vehicle[field] || date >= vehicle[field]
    saveEntry(
      entry,
      newer
        ? [
            {
              table: 'vehicle',
              put: {
                ...vehicle,
                [field]: date,
                ...(insurance ? { insurer: insurer.trim() || null, ncd_percent: ncd } : {}),
              },
            },
          ]
        : [],
    )
    finish(entry.id)
  }
  return (
    <Screen
      keyboard
      bar={<FormBar vehicle={vehicle} setVehicle={setVehicle} existing={existing} />}
      footer={
        <Button
          title={paid > 0 ? t('log.saveAmount', { amount: formatRm(paid) }) : t('save')}
          onPress={save}
        />
      }
    >
      <Segmented
        value={type}
        onChange={(next) => {
          setType(next)
          if (!existing) {
            setUntil(null)
            setAmount(null)
          }
        }}
        options={[
          { value: 'insurance', title: t('log.insurance') },
          { value: 'road_tax', title: t('log.roadTax') },
        ]}
      />
      <PaidCard
        value={paid}
        onChange={setAmount}
        max={type === 'insurance' ? 5_000 : 1_500}
        major={type === 'insurance' ? 100 : 50}
        step={type === 'insurance' ? 10 : 5}
      />
      <Card className="py-1">
        <Rows>
          <DateRow
            title={t('log.validUntil')}
            value={date}
            placeholder={t('cover.noDate')}
            onChange={(d) => d && setUntil(d)}
            quick={[
              { title: t('loan.yearsCount', { count: 1 }), date: nextExpiry(vehicle[field]) },
            ]}
          />
          <WhenRow at={form.at} onChange={form.setAt} />
          <PhotoRow garage={vehicle.garage_id} media={form.media} onChange={form.setMedia} />
        </Rows>
      </Card>
      {type === 'insurance' ? (
        <>
          <Field
            label={t('cover.insurer')}
            value={insurer}
            onChangeText={setInsurer}
            maxLength={80}
            returnKeyType="done"
          />
          <Section title={t('cover.ncdNow')}>
            <ChipWrap>
              {steps.map((step) => (
                <Chip
                  key={step}
                  title={`${step}%`}
                  on={ncd === step}
                  onPress={() => setNcd(ncd === step ? null : step)}
                />
              ))}
            </ChipWrap>
          </Section>
        </>
      ) : null}
    </Screen>
  )
}
