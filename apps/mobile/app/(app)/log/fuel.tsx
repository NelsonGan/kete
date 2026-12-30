import {
  budiPrice,
  checkFill,
  dateOf,
  type Entry,
  type EntryOf,
  formatKm,
  formatLitres,
  formatRm,
  formatRmShort,
  type Grade as GradeName,
  isMeterReading,
  type PumpQuote,
  pricesOn,
  quotaState,
  quoteForAmount,
  quoteForLitres,
  quoteForReceipt,
  type Vehicle,
  wholeDriver,
} from '@kete/shared'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useEntries, useReference, useTable } from '@/data'
import type { Draft } from '@/features/log/draft'
import { FormBar } from '@/features/log/FormBar'
import { PersonRow } from '@/features/log/PersonRow'
import { OdometerRow, PhotoRow, PlaceRow, Refused, WhenRow } from '@/features/log/parts'
import { useFinish } from '@/features/log/useFinish'
import { useLogForm, useLogTarget } from '@/features/log/useLogForm'
import { NoVehicle } from '@/features/NoVehicle'
import { useOnline } from '@/lib/online'
import {
  Button,
  Card,
  Chip,
  Grade,
  gradeLook,
  Icon,
  type Key,
  Keypad,
  Notice,
  Press,
  PumpPanel,
  PumpRow,
  press,
  Row,
  Rows,
  Ruler,
  Screen,
  TankGauge,
  Text,
  Toggle,
} from '@/ui'

const burnsFuel = (v: Vehicle) => v.power !== 'ev'

export default function FuelRoute() {
  const target = useLogTarget(burnsFuel)
  const existing = target.existing?.kind === 'fuel' ? target.existing : null
  if (!target.vehicle) return <NoVehicle />
  return (
    <FuelForm key={target.vehicle.id} {...target} vehicle={target.vehicle} existing={existing} />
  )
}

/** Amounts this vehicle is usually filled with, or the ones people ask for. */
function usualAmounts(entries: readonly Entry[], motorcycle: boolean): number[] {
  const counts = new Map<number, number>()
  for (const entry of entries.slice(0, 60)) {
    if (entry.kind === 'fuel' && entry.amount_sen % 100 === 0 && entry.amount_sen > 0) {
      counts.set(entry.amount_sen, (counts.get(entry.amount_sen) ?? 0) + 1)
    }
  }
  const own = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([sen]) => sen)
  const common = motorcycle ? [500, 800, 1_000] : [3_000, 5_000, 6_000]
  return [...new Set([...own, ...common])].slice(0, 3).sort((a, b) => a - b)
}

type Typing = 'amount' | 'litres' | null

function FuelForm({
  vehicle,
  setVehicle,
  existing,
  draft,
}: {
  vehicle: Vehicle
  setVehicle: (vehicle: Vehicle) => void
  existing: EntryOf<'fuel'> | null
  draft: Draft
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const online = useOnline()
  const finish = useFinish(existing !== null)
  const { reference, prices } = useReference()
  const form = useLogForm({ vehicle, existing, draft, poi: 'fuel', kinds: ['fuel'] })
  const entries = useEntries(vehicle.id)
  const everyEntry = useTable('entry')
  const everybody = useTable('person')
  const motorcycle = vehicle.kind === 'motorcycle'
  const lastFill = entries.find(
    (e): e is EntryOf<'fuel'> => e.kind === 'fuel' && e.id !== existing?.id,
  )

  // Diesel in a petrol car is a mistake to prevent, whether tapped, said or read off a photo.
  const drinks = (g: GradeName) => (g === 'diesel') === (vehicle.power === 'diesel')
  const usualGrade = vehicle.grade ?? (vehicle.power === 'diesel' ? 'diesel' : '95')
  const [opened] = useState<GradeName>(
    existing?.detail.grade ?? (draft.grade && drinks(draft.grade) ? draft.grade : usualGrade),
  )
  const [grade, setGrade] = useState(opened)
  // A motorcycle is only asked when the grade was said or read, and could be wrong.
  const asked = !motorcycle || existing !== null || draft.grade != null
  const grades = (['95', '97', 'diesel'] as const).filter(
    (g) => g === opened || (drinks(g) && asked),
  )
  const [full, setFull] = useState(
    existing?.detail.full ?? draft.full ?? lastFill?.detail.full ?? true,
  )
  // Never filled in for the driver: our own guess comes from the km/L this would work out.
  const [level, setLevel] = useState<number | null>(
    existing?.detail.level_after == null
      ? null
      : Math.min(7, Math.max(1, Math.round(existing.detail.level_after / 12.5))),
  )
  const [missed, setMissed] = useState(existing?.detail.missed_before ?? false)
  // Only store figures from the receipt or a deliberate choice. The opening
  // suggestion must give way to whichever field is typed first.
  const suggested = lastFill?.amount_sen ?? (motorcycle ? 800 : 5_000)
  const [amount, setAmount] = useState<number | null>(
    existing?.amount_sen ?? draft.amount_sen ?? null,
  )
  const [fullEstimate, setFullEstimate] = useState<number | null>(null)
  const [litres, setLitres] = useState<number | null>(
    existing?.detail.litres_ml ?? draft.litres_ml ?? null,
  )
  // Which of two saved figures was only ever worked out, so it can be worked out again.
  const [workedOut, setWorkedOut] = useState(existing?.detail.worked_out ?? null)
  const [typing, setTyping] = useState<Typing>(null)
  const [text, setText] = useState<string | null>(null)

  const week = useMemo(() => pricesOn(prices, dateOf(form.at)), [prices, form.at])
  const quota = useMemo(() => {
    if (!form.person?.budi) return null
    const others = Object.values(everyEntry).filter((e) => e.id !== existing?.id)
    const driver = wholeDriver(form.person, Object.values(everybody), form.at)
    return quotaState(driver, others, reference.budi95.quota, form.at)
  }, [form.person, everybody, everyEntry, existing?.id, reference, form.at])
  const subsidised = week ? budiPrice(week, grade, dateOf(form.at)) !== null : false
  const left = quota && subsidised ? quota.leftMl : 0

  const input = useMemo(
    () => week && { week, grade, region: vehicle.region, budiLeftMl: left, date: dateOf(form.at) },
    [week, grade, vehicle.region, left, form.at],
  )

  // Saved with the pump's market price as if it had been paid, so opening it puts that right.
  const misread =
    existing !== null &&
    input !== null &&
    left > 0 &&
    existing.detail.budi_ml === 0 &&
    existing.detail.worked_out == null &&
    isMeterReading(existing.amount_sen, existing.detail.litres_ml, input)
  // Adding a photo or moving it to another vehicle must not work a saved fill's quota out again.
  const kept =
    existing !== null &&
    !misread &&
    amount === existing.amount_sen &&
    litres === existing.detail.litres_ml &&
    grade === existing.detail.grade &&
    (form.person?.id ?? null) === existing.person_id &&
    dateOf(form.at) === dateOf(existing.at)
      ? existing
      : null

  const quote: PumpQuote = useMemo(() => {
    if (kept) {
      const { litres_ml, budi_ml, price_sen, market_sen } = kept.detail
      return {
        amount_sen: kept.amount_sen,
        litres_ml,
        budi_ml,
        price_sen,
        market_sen: market_sen ?? 0,
      }
    }
    if (!input)
      return {
        amount_sen: amount ?? 0,
        litres_ml: litres ?? 0,
        budi_ml: 0,
        price_sen: 0,
        market_sen: 0,
      }
    if (amount !== null && litres !== null)
      return quoteForReceipt(amount, litres, input, !!form.person?.budi)
    if (litres !== null || fullEstimate !== null)
      return quoteForLitres(litres ?? fullEstimate ?? 0, input)
    return quoteForAmount(amount ?? suggested, input)
  }, [kept, input, amount, litres, form.person, fullEstimate, suggested])
  // The amount given was the pump's, before the subsidy came off.
  const metered = amount !== null && litres !== null && quote.amount_sen < amount ? amount : null

  /** The price is about to change, and a figure that came from the old one goes with it. */
  const reprice = () => {
    if (workedOut === 'litres') setLitres(null)
    if (workedOut === 'amount') setAmount(null)
    setWorkedOut(null)
    setText(null)
  }
  /** Another day or grade has another market price, so the meter's amount goes as well. */
  const remeter = () => {
    if (metered !== null) setAmount(null)
    reprice()
  }
  const pick = (sen: number) => {
    // A shortcut asks for a fresh quote. Only keypad edits keep both figures.
    setAmount(sen)
    setLitres(null)
    setWorkedOut(null)
    setFullEstimate(null)
    setText(null)
  }
  const fillUp = () => {
    const room = Math.max(0, (vehicle.tank_ml ?? 40_000) - (form.summary.level?.leftMl ?? 0) * 0.98)
    const enough = Math.max(motorcycle ? 1_500 : 10_000, Math.round(room / 10) * 10)
    setFullEstimate(enough)
    setLitres(null)
    setAmount(null)
    setWorkedOut(null)
    setFull(true)
    setText(null)
  }
  const onKey = (key: Key) => {
    if (!typing) return
    const shown =
      text ??
      (typing === 'amount' ? (quote.amount_sen / 100).toFixed(2) : formatLitres(quote.litres_ml, 2))
    const next = press(shown, key, {
      decimals: 2,
      maxDigits: typing === 'amount' ? 4 : 3,
      fresh: text === null,
    })
    setFullEstimate(null)
    // Typing one figure lets go of the other if it was worked out from it.
    if (workedOut !== null && workedOut !== typing) reprice()
    // Correcting the litres of a meter reading works out what was paid for the new ones.
    if (metered !== null && typing === 'litres' && text === null) setAmount(null)
    setWorkedOut(null)
    setText(next)
    if (typing === 'amount') setAmount(next === '' ? null : Math.round(Number(next) * 100))
    else setLitres(next === '' ? null : Math.round(Number(next) * 1000))
  }

  const typo = checkFill(quote.litres_ml, quote.amount_sen, vehicle.tank_ml)
  // A fill that took nothing from a quota with litres left did not run past it.
  const past =
    left > 0 && quote.budi_ml > 0 && quote.budi_ml < quote.litres_ml
      ? quote.litres_ml - quote.budi_ml
      : 0
  const typedOdo = form.odo.source !== null && form.odo.source !== 'guess' ? form.odo.km : null
  const lastFullOdo = entries.find(
    (e) =>
      e.kind === 'fuel' &&
      e.detail.full &&
      e.odo_km !== null &&
      e.odo_source !== 'guess' &&
      e.at < form.at &&
      e.id !== existing?.id,
  )?.odo_km
  const since =
    typedOdo !== null && lastFullOdo != null && typedOdo > lastFullOdo
      ? typedOdo - lastFullOdo
      : null
  // Further than a tank goes means a fill in between was never logged.
  const range = ((vehicle.tank_ml ?? 40_000) / 1000) * form.summary.kmPerL.value
  const probablyMissed =
    since !== null && form.summary.kmPerL.from === 'measured' && since > range * 1.25
  const after = quota && subsidised ? Math.max(0, quota.leftMl - quote.budi_ml) : null

  // What was just pumped is in there, whatever the gauge seemed to say.
  const share = quote.litres_ml / (vehicle.tank_ml ?? 40_000)
  const least = Math.min(7, Math.max(1, Math.ceil(share * 8)))
  const gauge = full || !vehicle.tank_ml || level === null ? null : Math.max(least, level)

  const derived =
    amount !== null && litres !== null && metered === null
      ? workedOut
      : litres !== null || fullEstimate !== null
        ? 'amount'
        : 'litres'
  const made = () =>
    form.build(
      quote.amount_sen,
      {
        litres_ml: quote.litres_ml,
        grade,
        budi_ml: Math.min(quote.budi_ml, quote.litres_ml),
        price_sen: quote.price_sen,
        market_sen: quote.market_sen || null,
        full,
        ...(gauge === null ? {} : { level_after: Math.round(gauge * 12.5) }),
        ...(missed ? { missed_before: true } : {}),
        ...(derived === null ? {} : { worked_out: derived }),
      },
      'fuel',
    )
  const wrong = form.refused(made())
  const save = () => {
    const entry = made()
    if (form.save(entry)) finish(entry)
  }

  const rmText =
    text !== null && typing === 'amount' ? text || '0' : (quote.amount_sen / 100).toFixed(2)
  const litreText =
    text !== null && typing === 'litres' ? text || '0' : formatLitres(quote.litres_ml, 2)
  const amounts = usualAmounts(entries, motorcycle)

  return (
    <Screen
      bar={
        <FormBar vehicle={vehicle} setVehicle={setVehicle} existing={existing} only={burnsFuel} />
      }
      footer={
        <Button
          title={t('log.saveAmount', { amount: formatRm(quote.amount_sen) })}
          badge={
            after !== null
              ? t('log.leftAfter', { litres: formatLitres(Math.round(after / 1000) * 1000) })
              : null
          }
          disabled={quote.amount_sen <= 0 || quote.litres_ml <= 0 || wrong !== null}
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
          value={rmText}
          height={typing ? 52 : 62}
          minLength={5}
          active={typing === 'amount'}
          spoken={formatRm(quote.amount_sen)}
          onPress={() => {
            setTyping(typing === 'amount' ? null : 'amount')
            setText(null)
          }}
        />
        <PumpRow
          label={t('log.litre')}
          value={litreText}
          height={typing ? 34 : 40}
          minLength={5}
          active={typing === 'litres'}
          spoken={`${litreText} ${t('log.litre')}`}
          onPress={() => {
            setTyping(typing === 'litres' ? null : 'litres')
            setText(null)
          }}
        />
        {typing ? null : (
          <PumpRow
            label={t('log.perLitre')}
            value={(quote.price_sen / 100).toFixed(2)}
            height={27}
            minLength={3}
          />
        )}
      </PumpPanel>

      <Refused field={wrong} typed={litres === null ? 'amount' : null} />
      {typo ? (
        <Notice
          look="warn"
          icon="warning-fill"
          title={t('log.tanks', { count: typo.tanks })}
          detail={t('log.tankHolds', {
            name: vehicle.name ?? vehicle.model ?? vehicle.plate,
            litres: formatLitres(vehicle.tank_ml ?? 0),
          })}
          end={
            typo.suggestSen !== null ? (
              <Button
                size="sm"
                title={`${formatRmShort(typo.suggestSen)}?`}
                onPress={() => pick(typo.suggestSen as number)}
              />
            ) : null
          }
        />
      ) : null}

      {typing ? (
        <>
          <Keypad onKey={onKey} labels={{ back: t('backspace'), point: t('point') }} />
          <Button
            size="md"
            look="quiet"
            title={t('done')}
            onPress={() => {
              setTyping(null)
              setText(null)
            }}
          />
        </>
      ) : (
        <>
          {motorcycle ? (
            <View className="flex-row gap-2.5">
              {[...amounts, null].map((sen) => {
                const on =
                  sen === null ? fullEstimate !== null : quote.amount_sen === sen && litres === null
                return (
                  <Press
                    key={sen ?? 'full'}
                    onPress={() => (sen === null ? fillUp() : pick(sen))}
                    accessibilityState={{ selected: on }}
                    className="h-[92px] flex-1 items-center justify-center rounded-[22px]"
                    style={{ backgroundColor: on ? '#FFCB05' : undefined }}
                  >
                    {on ? null : <View className="absolute inset-0 rounded-[22px] bg-card" />}
                    <Text variant="fact" color={on ? '#15181D' : undefined}>
                      {sen === null ? t('log.full') : formatRmShort(sen)}
                    </Text>
                  </Press>
                )
              })}
            </View>
          ) : (
            <>
              <Ruler
                label={t('log.rm')}
                value={Math.round(quote.amount_sen / 100)}
                max={250}
                onChange={(rm) => pick(rm * 100)}
              />
              <View className="flex-row justify-center gap-2">
                {amounts.map((sen) => (
                  <Chip
                    key={sen}
                    title={formatRmShort(sen)}
                    on={litres === null && quote.amount_sen === sen}
                    onPress={() => pick(sen)}
                  />
                ))}
                <Chip title={t('log.full')} on={fullEstimate !== null} onPress={fillUp} />
              </View>
            </>
          )}

          {grades.length < 2 ? null : (
            <View className="flex-row gap-2">
              {grades.map((g) => {
                const on = g === grade
                const look = gradeLook(g)
                return (
                  <Press
                    key={g}
                    feel="tick"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={t(`grades.${g}`)}
                    onPress={() => {
                      if (g !== grade) remeter()
                      setGrade(g)
                    }}
                    className="h-14 flex-1 flex-row items-center justify-center gap-1.5 rounded-full px-2"
                    style={{ backgroundColor: on ? look.background : undefined }}
                  >
                    {on ? null : <View className="absolute inset-0 rounded-full bg-card" />}
                    <Grade grade={g} size={34} inverted={on} />
                    <Text
                      variant="small"
                      color={on ? look.ink : undefined}
                      numberOfLines={1}
                      style={{ flexShrink: 1 }}
                    >
                      {t(`grades.${g}`)}
                    </Text>
                  </Press>
                )
              })}
            </View>
          )}

          {metered !== null ? (
            <Notice
              icon="check-circle-fill"
              title={t('log.subsidyOff', { amount: formatRm(metered - quote.amount_sen) })}
              detail={t('log.pumpShowed', { amount: formatRm(metered) })}
            />
          ) : null}
          {past > 0 ? (
            <Notice
              look="warn"
              icon="warning-fill"
              title={t('log.pastQuota', { litres: formatLitres(past) })}
              detail={t('log.pastQuotaDetail', { price: formatRm(quote.market_sen) })}
              onPress={() => router.push('/quota/before')}
              end={<Icon name="caret-right-bold" size={18} tone="yellow-text" />}
            />
          ) : null}
          {probablyMissed && !missed ? (
            <Notice
              icon="question-fill"
              title={t('log.missed')}
              detail={t('log.missedDetail')}
              end={<Button size="sm" title={t('log.missedYes')} onPress={() => setMissed(true)} />}
            />
          ) : null}

          <Card className="py-1">
            <Rows>
              <PlaceRow
                place={form.place}
                onChange={form.setPlace}
                kind="fuel"
                usual={form.usual}
                here={form.here}
              />
              <OdometerRow
                value={form.odo}
                onChange={form.setOdo}
                readings={form.summary.readings}
                expected={form.expected}
                at={form.at}
                since={since !== null ? t('log.sinceLast', { km: formatKm(since) }) : null}
                onScan={() => router.push('/scan')}
              />
              <View>
                <Row
                  start={
                    <View className="h-10 w-10 items-center justify-center rounded-full bg-inset">
                      <Icon name="gas-can-fill" size={21} />
                    </View>
                  }
                  title={t('log.filledUp')}
                  detail={t('log.filledUpDetail')}
                  end={<Toggle on={full} onChange={setFull} label={t('log.filledUp')} />}
                />
                {full || !vehicle.tank_ml ? null : (
                  <View className="gap-1 pb-3">
                    <Text variant="label">{t('log.level')}</Text>
                    <Text variant="support" tone="ink2">
                      {t('log.levelDetail')}
                    </Text>
                    <TankGauge
                      value={gauge}
                      least={least}
                      onChange={setLevel}
                      label={t('log.level')}
                    />
                  </View>
                )}
              </View>
              <WhenRow
                at={form.at}
                onChange={(at) => {
                  if (dateOf(at) !== dateOf(form.at)) remeter()
                  form.setAt(at)
                }}
              />
              {subsidised ? (
                <PersonRow
                  people={form.people}
                  value={form.person}
                  onChange={(person) => {
                    if (person?.id !== form.person?.id) reprice()
                    form.setPerson(person)
                  }}
                />
              ) : null}
              <PhotoRow garage={vehicle.garage_id} media={form.media} onChange={form.setMedia} />
            </Rows>
          </Card>
        </>
      )}
    </Screen>
  )
}
