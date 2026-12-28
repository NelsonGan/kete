import {
  type ChargePlace,
  type EntryOf,
  formatKm,
  formatKwh,
  formatRm,
  formatSen,
  isCharge,
  type Vehicle,
} from '@kete/shared'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useEntries, useReference } from '@/data'
import type { Draft } from '@/features/log/draft'
import { FormBar } from '@/features/log/FormBar'
import { OdometerRow, PhotoRow, PlaceRow, Refused, WhenRow } from '@/features/log/parts'
import { useFinish } from '@/features/log/useFinish'
import { useLogForm, useLogTarget } from '@/features/log/useLogForm'
import { NoVehicle } from '@/features/NoVehicle'
import { useOnline } from '@/lib/online'
import { useTheme } from '@/theme'
import {
  Button,
  Card,
  type Key,
  Keypad,
  Notice,
  Plug,
  Press,
  PumpPanel,
  PumpRow,
  press,
  RangeTicks,
  Rows,
  Screen,
  Text,
} from '@/ui'

const plugsIn = (v: Vehicle) => v.power === 'ev' || v.power === 'phev'
const PLACES: readonly ChargePlace[] = ['home', 'ac', 'dc']

export default function ChargeRoute() {
  const target = useLogTarget(plugsIn)
  const existing = target.existing?.kind === 'charge' ? target.existing : null
  if (!target.vehicle) return <NoVehicle />
  return (
    <ChargeForm key={target.vehicle.id} {...target} vehicle={target.vehicle} existing={existing} />
  )
}

function ChargeForm({
  vehicle,
  setVehicle,
  existing,
  draft,
}: {
  vehicle: Vehicle
  setVehicle: (vehicle: Vehicle) => void
  existing: EntryOf<'charge'> | null
  draft: Draft
}) {
  const { t } = useTranslation()
  const { color } = useTheme()
  const online = useOnline()
  const finish = useFinish(existing !== null)
  const { reference } = useReference()
  const form = useLogForm({ vehicle, existing, draft, poi: 'charge', kinds: ['charge'] })
  const past = useEntries(vehicle.id)
    .filter(isCharge)
    .filter((e) => e.id !== existing?.id)
  const last = past.find((e) => e.at < form.at)

  const [place, setPlace] = useState<ChargePlace>(
    existing?.detail.place ?? draft.charge_place ?? vehicle.charges_at ?? 'home',
  )
  const [soc, setSoc] = useState(() => {
    // Where this driver usually unplugs, at this sort of place.
    const usual = past.find((e) => e.detail.place === place && e.detail.soc_to !== null)?.detail
    const to = existing?.detail.soc_to ?? draft.soc_to ?? usual?.soc_to ?? 80
    const now = form.summary.battery?.percent ?? 30
    // Nobody plugs in a car that is already full, so that guess was wrong.
    const guess = now > to - 10 ? (usual?.soc_from ?? now) : now
    const from = existing?.detail.soc_from ?? draft.soc_from ?? Math.min(guess, to - 5)
    return { from: Math.max(0, from), to }
  })
  const [energy, setEnergy] = useState<number | null>(
    existing?.detail.energy_wh ?? draft.energy_wh ?? null,
  )
  const [amount, setAmount] = useState<number | null>(
    existing?.amount_sen ?? draft.amount_sen ?? null,
  )
  const [typing, setTyping] = useState<'amount' | 'energy' | null>(null)
  const [text, setText] = useState<string | null>(null)

  // What this driver paid last time at the same sort of place, or what is usual.
  const rate = useMemo(() => {
    const same = past.find((e) => e.detail.place === place && e.detail.price_sen)
    if (same?.detail.price_sen) return same.detail.price_sen
    return place === 'home'
      ? reference.home.flatSen
      : place === 'ac'
        ? reference.publicCharge.acSen
        : reference.publicCharge.dcSen
  }, [past, place, reference])

  const battery = vehicle.battery_wh ?? 0
  const wh =
    energy ??
    (amount !== null && !battery
      ? Math.round((amount / rate) * 1000)
      : Math.round((((soc.to - soc.from) / 100) * battery) / 100) * 100)
  const sen = amount ?? Math.round((wh / 1000) * rate)
  const perKwh = wh > 0 ? sen / (wh / 1000) : rate

  const onKey = (key: Key) => {
    if (!typing) return
    const shown = text ?? (typing === 'amount' ? (sen / 100).toFixed(2) : (wh / 1000).toFixed(2))
    const next = press(shown, key, {
      decimals: 2,
      maxDigits: typing === 'amount' ? 4 : 3,
      fresh: text === null,
    })
    setText(next)
    const value = Number(next || '0')
    if (typing === 'amount') setAmount(Math.round(value * 100))
    else setEnergy(Math.round(value * 1000))
  }
  const stop = () => {
    setTyping(null)
    setText(null)
  }
  const toggleTyping = (field: 'amount' | 'energy') => {
    setTyping(typing === field ? null : field)
    setText(null)
  }

  const typedOdo = form.odo.source !== null && form.odo.source !== 'guess' ? form.odo.km : null
  const since =
    typedOdo !== null && last?.odo_km && last.odo_source !== 'guess' && typedOdo > last.odo_km
      ? typedOdo - last.odo_km
      : null
  // Charging at a socket you own costs the same however far you went, so this is
  // what a kilometre on this charge will cost.
  const senKm = perKwh / form.summary.kmPerKwh.value

  const made = () =>
    form.build(
      sen,
      {
        ...existing?.detail,
        energy_wh: wh,
        place,
        price_sen: Math.min(100_000, Math.round(perKwh * 100) / 100),
        soc_from: battery || existing?.detail.soc_from != null ? soc.from : null,
        soc_to: battery || existing?.detail.soc_to != null ? soc.to : null,
        minutes: existing?.detail.minutes ?? draft.minutes ?? null,
      },
      'charge',
    )
  const wrong = form.refused(made())
  const save = () => {
    const entry = made()
    if (form.save(entry)) finish(entry.id)
  }

  return (
    <Screen
      bar={<FormBar vehicle={vehicle} setVehicle={setVehicle} existing={existing} only={plugsIn} />}
      footer={
        <Button
          title={t('log.saveAmount', { amount: formatRm(sen) })}
          badge={wh > 0 ? t('receipt.senKm', { sen: formatSen(senKm) }) : null}
          disabled={wh <= 0 || wrong !== null}
          onPress={save}
        />
      }
    >
      {!online ? (
        <Notice icon="cloud-slash-fill" title={t('offline')} detail={t('offlineSaved')} />
      ) : null}
      <PumpPanel>
        <PumpRow
          label={t('log.rm')}
          value={typing === 'amount' && text !== null ? text || '0' : (sen / 100).toFixed(2)}
          height={typing ? 52 : 60}
          minLength={5}
          active={typing === 'amount'}
          spoken={formatRm(sen)}
          onPress={() => toggleTyping('amount')}
        />
        <PumpRow
          label={t('log.kwh')}
          value={typing === 'energy' && text !== null ? text || '0' : (wh / 1000).toFixed(2)}
          height={typing ? 34 : 38}
          minLength={5}
          active={typing === 'energy'}
          spoken={`${formatKwh(wh)} kWh`}
          onPress={() => toggleTyping('energy')}
        />
        {typing ? null : (
          <PumpRow
            label={t('log.perKwh')}
            value={(perKwh / 100).toFixed(2)}
            height={26}
            minLength={3}
          />
        )}
      </PumpPanel>
      <Refused field={wrong} typed={energy === null ? 'amount' : null} />
      {typing ? (
        <>
          <Keypad onKey={onKey} labels={{ back: t('backspace'), point: t('point') }} />
          <Button size="md" look="quiet" title={t('done')} onPress={stop} />
        </>
      ) : (
        <>
          {battery ? (
            <Card className="gap-3 pb-3">
              <View className="flex-row items-center justify-between">
                <Text variant="label">{t('vehicle.battery')}</Text>
                <Text variant="support" tone="ink2">
                  {t('log.batteryAdded', { percent: soc.to - soc.from })}
                </Text>
              </View>
              <RangeTicks
                from={soc.from}
                to={soc.to}
                labels={{ from: t('log.batteryFrom'), to: t('log.batteryTo') }}
                onChange={(from, to) => setSoc({ from, to })}
              />
            </Card>
          ) : null}
          <View className="flex-row gap-2.5">
            {PLACES.map((p) => {
              const on = p === place
              return (
                <Press
                  key={p}
                  feel="tick"
                  onPress={() => setPlace(p)}
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={t(`places.${p}`)}
                  className="h-[60px] flex-1 flex-row items-center gap-2.5 rounded-[22px] px-3"
                  style={{ backgroundColor: on ? color.cta : color.card }}
                >
                  <Plug place={p} size={36} />
                  <Text
                    variant="label"
                    color={on ? color['on-cta'] : color.ink}
                    numberOfLines={1}
                    style={{ flexShrink: 1 }}
                  >
                    {t(`places.${p}`)}
                  </Text>
                </Press>
              )
            })}
          </View>
          <Card className="py-1">
            <Rows>
              {place === 'home' ? null : (
                <PlaceRow
                  place={form.place}
                  onChange={form.setPlace}
                  kind="charge"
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
                since={since !== null ? t('log.sinceCharge', { km: formatKm(since) }) : null}
              />
              <WhenRow at={form.at} onChange={form.setAt} />
              <PhotoRow garage={vehicle.garage_id} media={form.media} onChange={form.setMedia} />
            </Rows>
          </Card>
        </>
      )}
    </Screen>
  )
}
