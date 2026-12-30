import {
  dateOf,
  type Entry,
  type EntryOf,
  fillParts,
  formatAmount,
  formatKm,
  formatKwh,
  formatLitres,
  formatRm,
  formatSen,
  marketCost,
  officialService,
  tripClaim,
  type Vehicle,
} from '@kete/shared'
import { Image } from 'expo-image'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Fragment, type ReactNode, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal, Pressable, View } from 'react-native'
import {
  loadServicePrices,
  useEntry,
  useMediaUri,
  usePeople,
  useQuota,
  useSummary,
  useVehicle,
} from '@/data'
import { FORM } from '@/features/log/draft'
import { ReminderOffer } from '@/features/reminders/Offer'
import { useWords } from '@/features/words'
import { longDate, sayClock } from '@/lib/dates'
import { joinPhrases } from '@/lib/phrases'
import { shareView, type ViewRef } from '@/lib/share'
import {
  Barcode,
  Button,
  ButtonRow,
  Card,
  Dashes,
  Empty,
  Num,
  Paper,
  PaperLine,
  Plate,
  Press,
  Printer,
  RoundButton,
  Row,
  Screen,
  Stamp,
  Text,
  Tile,
  TopBar,
  useLeave,
} from '@/ui'

export default function EntryRoute() {
  const { t } = useTranslation()
  const { id } = useLocalSearchParams<{ id: string }>()
  const entry = useEntry(id)
  const vehicle = useVehicle(entry?.vehicle_id)
  if (!entry || !vehicle) {
    return (
      <Screen bar={<TopBar />}>
        <Empty icon="receipt-fill" title={t('deleted')} />
      </Screen>
    )
  }
  if (entry.kind === 'fuel') return <FuelReceipt entry={entry} vehicle={vehicle} />
  if (entry.kind === 'charge') return <ChargeReceipt entry={entry} vehicle={vehicle} />
  return <Record entry={entry} vehicle={vehicle} />
}

const useEdit = (entry: Entry) => {
  const router = useRouter()
  return () => router.push({ pathname: FORM[entry.kind] as '/log/fuel', params: { id: entry.id } })
}

/** The panel a fill and a charge share: one number, and the receipt feeding out under it. */
function Printed({
  entry,
  vehicle,
  label,
  value,
  about,
  unit,
  over,
  children,
  hint,
}: {
  entry: Entry
  vehicle: Vehicle
  label: string
  value: string
  /** Worked out from a figure nobody measured. */
  about?: boolean
  unit: string
  over: string | null
  children: ReactNode
  hint?: string | null
}) {
  const { t } = useTranslation()
  const { fresh } = useLocalSearchParams<{ fresh?: string }>()
  const leave = useLeave()
  const edit = useEdit(entry)
  const paper = useRef<ViewRef>(null)
  const [brand, ...rest] = (entry.place_name ?? '').split(' ')
  const date = joinPhrases(longDate(dateOf(entry.at)), sayClock(entry.at))
  const receipt = (
    <View ref={paper} collapsable={false}>
      <Paper>
        <View className="flex-row items-start justify-between gap-3">
          <Text variant="fact" tone="paper-ink" numberOfLines={1} style={{ flexShrink: 1 }}>
            {brand || t(`kinds.${entry.kind}`)}
          </Text>
          <Plate plate={vehicle.plate} ev={vehicle.ev_plate} size="sm" />
        </View>
        <Text
          variant="scale"
          tone="paper-ink2"
          style={{ fontSize: 15, lineHeight: 21, paddingTop: 4 }}
        >
          {[rest.join(' '), date].filter(Boolean).join(', ')}
        </Text>
        <Dashes />
        {children}
        <Barcode seed={entry.id} />
      </Paper>
    </View>
  )
  return (
    <Screen
      face={vehicle.face}
      bar={
        <TopBar
          title={fresh ? t('receipt.saved') : t(`kinds.${entry.kind}`)}
          close={Boolean(fresh)}
          action={{ icon: 'pencil-simple-fill', label: t('edit'), onPress: edit }}
        />
      }
      hero={
        <View className="px-[22px] pt-4 pb-9">
          <Text variant="label">{label}</Text>
          <Num
            variant="hero"
            before={about ? '~' : undefined}
            value={value}
            unit={over ? undefined : unit}
            accessibilityLabel={about ? `${t('about')} ${value} ${unit}` : undefined}
          />
          {over ? (
            <Text variant="heading" tone="ink">
              {unit}
              <Text variant="heading" tone="ink2">{` ${over}`}</Text>
            </Text>
          ) : null}
          <View className="pt-7">
            {fresh ? <Printer>{receipt}</Printer> : <View className="px-[22px]">{receipt}</View>}
          </View>
        </View>
      }
      footer={
        <ButtonRow>
          <View className="flex-1">
            <Button title={t('done')} onPress={leave} />
          </View>
          <RoundButton
            size={58}
            icon="export-bold"
            label={t('share')}
            onPress={() => void shareView(paper, t('share'))}
          />
        </ButtonRow>
      }
    >
      {hint ? (
        <Text variant="support" tone="ink2" center>
          {hint}
        </Text>
      ) : null}
      {fresh ? <ReminderOffer /> : null}
      <Photos entry={entry} />
    </Screen>
  )
}

function FuelReceipt({ entry, vehicle }: { entry: EntryOf<'fuel'>; vehicle: Vehicle }) {
  const { t } = useTranslation()
  const summary = useSummary(vehicle)
  const people = usePeople(vehicle.garage_id)
  const person = people.find((p) => p.id === entry.person_id) ?? null
  const quota = useQuota(person)
  const { detail } = entry
  const tank = summary.tanks.find((x) => x.entryId === entry.id)
  const measured = tank && !tank.suspect ? tank : null
  const estimate = summary.estimates.find((x) => x.entryId === entry.id)
  const good = measured ?? (estimate && !estimate.suspect ? estimate : null)
  const suspect = (tank ?? estimate)?.suspect
  const about = good !== null && measured === null
  const market = detail.market_sen ? marketCost(detail.litres_ml, detail.market_sen) : null
  const kept = market !== null && detail.budi_ml > 0 ? market - entry.amount_sen : 0
  const grade = t(`grades.${detail.grade}`)
  const parts = fillParts(entry.amount_sen, detail)
  // Two prices with one part too small to show: the average, named for what most of it was.
  const mixed = !parts && detail.budi_ml > 0 && detail.budi_ml < detail.litres_ml
  const mostlyBudi = detail.budi_ml > 0 && detail.budi_ml * 2 >= detail.litres_ml
  const lines = parts
    ? [
        { title: t('receipt.budiLine', { grade }), ...parts.budi },
        { title: t('prices.atMarket', { grade }), ...parts.market },
      ]
    : [
        {
          title: mostlyBudi ? t('receipt.budiLine', { grade }) : grade,
          litres_ml: detail.litres_ml,
          price_sen: mixed
            ? Math.round((entry.amount_sen * 1000) / detail.litres_ml)
            : detail.price_sen,
          amount_sen: entry.amount_sen,
        },
      ]
  const senKm = good
    ? good.amountSen / good.km
    : detail.litres_ml
      ? entry.amount_sen / ((detail.litres_ml / 1000) * summary.kmPerL.value)
      : null
  const read = entry.odo_km !== null && entry.odo_source !== 'guess'
  const hint = good
    ? about
      ? t('receipt.estimatedDetail')
      : null
    : suspect
      ? t(suspect === 'missed_fill' ? 'receipt.missing' : 'logbook.checkOdometer')
      : summary.short.includes(entry.id)
        ? t('logbook.tooShort')
        : read
          ? t('receipt.needFull')
          : t('receipt.needOdo')
  return (
    <Printed
      entry={entry}
      vehicle={vehicle}
      label={good ? t(about ? 'receipt.estimated' : 'receipt.thisTank') : grade}
      about={about}
      value={good ? good.kmPerL.toFixed(1) : formatLitres(detail.litres_ml)}
      unit={good ? 'km/L' : 'L'}
      over={good ? t('receipt.over', { km: formatKm(good.km) }) : null}
      hint={hint}
    >
      {lines.map((line) => (
        <Fragment key={line.title}>
          <PaperLine title={line.title} value={`${formatLitres(line.litres_ml, 2)} L`} />
          <PaperLine
            title={t('receipt.at', { price: formatRm(line.price_sen) })}
            value={formatRm(line.amount_sen)}
          />
        </Fragment>
      ))}
      {kept > 0 && market !== null ? (
        <PaperLine title={t('receipt.market')} value={formatRm(market)} struck />
      ) : null}
      <Dashes />
      <PaperLine strong title={t('receipt.total')} value={formatRm(entry.amount_sen)} />
      <Dashes />
      {senKm !== null ? (
        <PaperLine
          title={t('receipt.fuelCost')}
          value={t('receipt.senKm', { sen: `${measured ? '' : '~'}${formatSen(senKm)}` })}
        />
      ) : null}
      {kept > 0 ? <PaperLine title={t('receipt.subsidy')} value={formatRm(kept)} /> : null}
      {quota && detail.budi_ml > 0 ? (
        <PaperLine
          title={t('receipt.quotaLeft')}
          value={`~${formatLitres(Math.round(quota.leftMl / 1000) * 1000)} L`}
        />
      ) : null}
      {entry.odo_km !== null ? (
        <PaperLine
          title={t('log.odometer')}
          value={`${read ? '' : '~'}${formatKm(entry.odo_km)} km`}
        />
      ) : null}
    </Printed>
  )
}

function ChargeReceipt({ entry, vehicle }: { entry: EntryOf<'charge'>; vehicle: Vehicle }) {
  const { t } = useTranslation()
  const summary = useSummary(vehicle)
  const { detail } = entry
  const perKwh = detail.energy_wh ? entry.amount_sen / (detail.energy_wh / 1000) : 0
  const senKm = perKwh / summary.kmPerKwh.value
  return (
    <Printed
      entry={entry}
      vehicle={vehicle}
      label={t('receipt.charged', { place: t(`places.${detail.place}`) })}
      value={formatSen(senKm)}
      about={summary.kmPerKwh.from !== 'measured'}
      unit={t('perKm')}
      over={null}
    >
      <PaperLine title={t('scan.energy')} value={`${formatKwh(detail.energy_wh, 2)} kWh`} />
      <PaperLine
        title={t('receipt.at', { price: formatRm(perKwh) })}
        value={formatRm(entry.amount_sen)}
      />
      {detail.soc_from !== null && detail.soc_to !== null ? (
        <PaperLine title={t('vehicle.battery')} value={`${detail.soc_from}% – ${detail.soc_to}%`} />
      ) : null}
      <Dashes />
      <PaperLine strong title={t('receipt.total')} value={formatRm(entry.amount_sen)} />
      {entry.odo_km !== null ? (
        <PaperLine
          title={t('log.odometer')}
          value={`${entry.odo_source === 'guess' ? '~' : ''}${formatKm(entry.odo_km)} km`}
        />
      ) : null}
    </Printed>
  )
}

/** Everything else, as the paper it came with. */
function Record({ entry, vehicle }: { entry: Entry; vehicle: Vehicle }) {
  const { t } = useTranslation()
  const words = useWords()
  const { fresh } = useLocalSearchParams<{ fresh?: string }>()
  const edit = useEdit(entry)
  const leave = useLeave()
  const paper = useRef<ViewRef>(null)
  const { title, detail } = words.entry(entry)
  const date = dateOf(entry.at)
  const care = entry.kind === 'care' ? entry.detail : null
  const official = care?.service_km
    ? officialService(vehicle, care.service_km, loadServicePrices().lists)
    : null
  // A bill has tax in it. Against a price without, an honest one would look dear.
  const list = official && !official.noTax ? official.sen : null
  const gap = list !== null ? entry.amount_sen - list : 0
  return (
    <Screen
      bar={
        <TopBar
          title={longDate(date)}
          close={Boolean(fresh)}
          action={
            entry.kind === 'odometer'
              ? null
              : { icon: 'pencil-simple-fill', label: t('edit'), onPress: edit }
          }
        />
      }
      footer={
        <ButtonRow>
          <View className="flex-1">
            <Button title={t('done')} onPress={leave} />
          </View>
          <RoundButton
            size={58}
            look="quiet"
            icon="export-bold"
            label={t('receipt.shareRecord')}
            onPress={() => void shareView(paper, t('receipt.shareRecord'))}
          />
        </ButtonRow>
      }
    >
      <View className="gap-1 pt-2 pb-1">
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
        {detail ? <Text tone="ink2">{detail}</Text> : null}
      </View>
      <View ref={paper} collapsable={false}>
        <Paper>
          <View className="flex-row items-center justify-between">
            <Text variant="fact" tone="paper-ink">
              {care ? t('receipt.invoice') : t(`kinds.${entry.kind}`)}
            </Text>
            <Plate plate={vehicle.plate} ev={vehicle.ev_plate} size="sm" />
          </View>
          <Text
            variant="scale"
            tone="paper-ink2"
            style={{ fontSize: 15, lineHeight: 21, paddingTop: 4 }}
          >
            {[
              entry.odo_km !== null
                ? `${t('log.odometer')} ${entry.odo_source === 'guess' ? '~' : ''}${formatKm(entry.odo_km)} km`
                : null,
              sayClock(entry.at),
            ]
              .filter(Boolean)
              .join(', ')}
          </Text>
          {care?.items.length || (entry.kind === 'wash' && entry.detail.extras.length) ? (
            <Dashes />
          ) : null}
          {care?.items.map((item, i) => (
            <PaperLine
              // biome-ignore lint/suspicious/noArrayIndexKey: an invoice can list one part twice
              key={`${item.id}${i}`}
              title={item.name ?? words.job(item.id)}
              value={item.cost_sen === undefined ? '' : formatAmount(item.cost_sen)}
            />
          ))}
          {care?.labour_sen ? (
            <PaperLine title={t('receipt.labour')} value={formatAmount(care.labour_sen)} />
          ) : null}
          {entry.kind === 'wash'
            ? entry.detail.extras.map((extra) => (
                <PaperLine key={extra} title={t(`extras.${extra as 'wax'}`)} value="" />
              ))
            : null}
          {entry.kind === 'work' ? <Claimed trip={entry} /> : null}
          {entry.amount_sen > 0 ? (
            <>
              <Dashes />
              <PaperLine strong title={t('receipt.total')} value={formatRm(entry.amount_sen)} />
            </>
          ) : null}
          {care ? (
            <View className="items-end pt-2 pb-1">
              <Stamp title={t('receipt.stamp')} detail={longDate(date).toUpperCase()} />
            </View>
          ) : null}
        </Paper>
      </View>
      {list !== null && care?.service_km && entry.amount_sen > 0 ? (
        <Card className="py-1.5">
          <Row
            start={<Tile icon="seal-check-fill" />}
            title={
              Math.abs(gap) < 100
                ? t('receipt.sameAsList')
                : gap < 0
                  ? t('receipt.underList', { amount: formatRm(-gap) })
                  : t('receipt.overList', { amount: formatRm(gap) })
            }
            detail={t('receipt.listFor', {
              make: vehicle.make ?? '',
              km: formatKm(care.service_km),
            })}
          />
        </Card>
      ) : null}
      {entry.note ? (
        <Card>
          <Text>{entry.note}</Text>
        </Card>
      ) : null}
      <Photos entry={entry} />
    </Screen>
  )
}

/** What a work trip comes to, line by line, since none of it was paid to anybody. */
function Claimed({ trip }: { trip: EntryOf<'work'> }) {
  const { t } = useTranslation()
  const { mileageSen, totalSen } = tripClaim(trip)
  const { km, rate_sen, extras_sen, purpose } = trip.detail
  return (
    <>
      <Dashes />
      {purpose ? <PaperLine title={purpose} value="" /> : null}
      <PaperLine
        title={
          rate_sen === null
            ? `${formatKm(km)} km`
            : `${formatKm(km)} km, ${t('claims.rate', { rate: formatRm(rate_sen) })}`
        }
        value={rate_sen === null ? '' : formatAmount(mileageSen)}
      />
      {extras_sen ? (
        <PaperLine title={t('claims.extras')} value={formatAmount(extras_sen)} />
      ) : null}
      {totalSen > 0 ? (
        <>
          <Dashes />
          <PaperLine strong title={t('receipt.total')} value={formatRm(totalSen)} />
        </>
      ) : null}
    </>
  )
}

function Photos({ entry }: { entry: Entry }) {
  if (!entry.media.length) return null
  return (
    <View className="flex-row flex-wrap gap-2.5">
      {entry.media.map((id) => (
        <Photo key={id} garage={entry.garage_id} id={id} />
      ))}
    </View>
  )
}

function Photo({ garage, id }: { garage: string; id: string }) {
  const { t } = useTranslation()
  const uri = useMediaUri(garage, id)
  const [open, setOpen] = useState(false)
  return (
    <>
      <Press
        onPress={() => setOpen(true)}
        accessibilityLabel={t('log.photo')}
        className="overflow-hidden rounded-[20px] bg-card"
      >
        <Image
          source={uri ? { uri } : null}
          style={{ width: 104, height: 104 }}
          contentFit="cover"
        />
      </Press>
      <Modal
        visible={open}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('close')}
          onPress={() => setOpen(false)}
          style={{ flex: 1, backgroundColor: 'rgba(10,11,13,0.96)', justifyContent: 'center' }}
        >
          <Image
            source={uri ? { uri } : null}
            style={{ width: '100%', height: '86%' }}
            contentFit="contain"
          />
        </Pressable>
      </Modal>
    </>
  )
}
