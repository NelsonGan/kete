import {
  distanceKm,
  formatKm,
  formatRm,
  formatRmShort,
  newId,
  type Place,
  type Trip,
  type Vehicle,
} from '@kete/shared'
import { useRouter } from 'expo-router'
import { type ReactNode, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import {
  claimedFor,
  useActions,
  useDriver,
  usePriceWeek,
  useQuota,
  useReference,
  useSummary,
  useTable,
  useVehicles,
} from '@/data'
import { VehiclePicker } from '@/features/log/parts'
import { chargeStopMinutes, loadHighways, planTrip } from '@/features/trip/plan'
import { useThisVehicle } from '@/features/useThisVehicle'
import { useWords } from '@/features/words'
import { shortDate, today } from '@/lib/dates'
import { useLocation } from '@/lib/location'
import { useTheme } from '@/theme'
import {
  Button,
  Card,
  Divider,
  Empty,
  Field,
  Icon,
  Money,
  Num,
  Press,
  Row,
  Rows,
  Screen,
  Section,
  Segmented,
  Sheet,
  Tag,
  Text,
  Ticks,
  Tile,
  TopBar,
} from '@/ui'

export default function TripRoute() {
  const first = useThisVehicle()
  const vehicles = useVehicles()
  const [picked, setPicked] = useState<string | null>(null)
  const vehicle = vehicles.find((v) => v.id === picked) ?? first
  if (!vehicle) return <Screen bar={<TopBar />} />
  return <Planner key={vehicle.id} vehicle={vehicle} onVehicle={(v) => setPicked(v.id)} />
}

/** Where most people are going, before they have to search. */
const POPULAR = ['george-town', 'ipoh', 'johor-bahru', 'melaka', 'kuantan', 'kota-bharu', 'kl']

// Outlives the change of vehicle, so comparing two cars does not start the trip again.
let last: { from: string | null; to: string | null } = { from: null, to: null }

function Planner({ vehicle, onVehicle }: { vehicle: Vehicle; onVehicle: (v: Vehicle) => void }) {
  const { t } = useTranslation()
  const router = useRouter()
  const { write } = useActions()
  const { position } = useLocation()
  const places = useMemo(() => loadHighways().places, [])
  const nearest = useMemo(
    () =>
      position
        ? places.reduce((a, b) => (distanceKm(position, b) < distanceKm(position, a) ? b : a))
        : places.find((p) => p.id === 'kl'),
    [places, position],
  )
  const [from, setFrom] = useState(last.from)
  const [to, setTo] = useState(last.to)
  const [asking, setAsking] = useState<'from' | 'to' | null>(null)
  const [both, setBoth] = useState(false)
  const start = places.find((p) => p.id === from) ?? nearest ?? null
  const end = places.find((p) => p.id === to) ?? null
  const summary = useSummary(vehicle)
  const quota = useQuota(useDriver(vehicle))
  const week = usePriceWeek()
  const { reference } = useReference()
  const trips = Object.values(useTable('trip')).sort((a, b) => (a.id < b.id ? 1 : -1))
  const cost = useMemo(
    () =>
      start && end
        ? planTrip({ from: start.id, to: end.id, vehicle, summary, week, quota, reference })
        : null,
    [start, end, vehicle, summary, week, quota, reference],
  )
  const times = both ? 2 : 1
  const pick = (place: Place) => {
    if (asking === 'from') {
      setFrom(place.id)
      last = { ...last, from: place.id }
    } else {
      setTo(place.id)
      last = { ...last, to: place.id }
    }
    setAsking(null)
  }
  const split = () => {
    if (!start || !end || !cost) return
    const trip: Trip = {
      id: newId(),
      garage_id: vehicle.garage_id,
      vehicle_id: vehicle.id,
      from_id: start.id,
      to_id: end.id,
      from_name: start.name,
      to_name: end.name,
      both_ways: both,
      on_date: today(),
      km: cost.km * times,
      energy_sen: cost.energySen * times,
      toll_sen: cost.tollSen * times,
      people: [{ name: t('split.me'), paid_sen: cost.totalSen * times, settled: true }],
    }
    write({ table: 'trip', put: trip })
    router.push({ pathname: '/trip/[id]', params: { id: trip.id } })
  }
  return (
    <Screen
      bar={
        <TopBar
          title={vehicle ? undefined : t('trip.title')}
          center={<VehiclePicker vehicle={vehicle} onChange={onVehicle} />}
        />
      }
      footer={cost ? <Button title={t('trip.split')} onPress={split} /> : undefined}
    >
      <Sign
        from={start?.name ?? ''}
        to={end?.name ?? null}
        highway={cost?.route.highways[0] ?? null}
        km={cost ? cost.km * times : null}
        onFrom={() => setAsking('from')}
        onTo={() => setAsking('to')}
      />
      {end ? null : (
        <>
          <Card className="py-1">
            <Rows>
              {POPULAR.filter((id) => id !== start?.id).flatMap((id) => {
                const place = places.find((p) => p.id === id)
                return place
                  ? [
                      <Row
                        key={id}
                        title={place.name}
                        detail={place.state === place.name ? null : place.state}
                        chevron
                        onPress={() => pick(place)}
                      />,
                    ]
                  : []
              })}
            </Rows>
          </Card>
          {trips.length ? (
            <Section title={t('trip.recent')}>
              <Card className="py-1">
                <Rows>
                  {trips.slice(0, 6).map((trip) => (
                    <Row
                      key={trip.id}
                      title={`${trip.from_name} – ${trip.to_name}`}
                      detail={shortDate(trip.on_date)}
                      end={
                        <Text variant="label">
                          {formatRmShort(trip.energy_sen + trip.toll_sen)}
                        </Text>
                      }
                      onPress={() =>
                        router.push({ pathname: '/trip/[id]', params: { id: trip.id } })
                      }
                    />
                  ))}
                </Rows>
              </Card>
            </Section>
          ) : null}
        </>
      )}
      {end && !cost ? <Empty icon="path-fill" title={t('trip.noRoute')} /> : null}
      {cost && start && end ? (
        <>
          <Segmented
            value={both ? 'both' : 'one'}
            onChange={(v) => setBoth(v === 'both')}
            options={[
              { value: 'one', title: t('trip.oneWay') },
              { value: 'both', title: t('trip.bothWays') },
            ]}
          />
          <View className="flex-row gap-2.5">
            <Sum
              title={t(vehicle.power === 'ev' ? 'trip.charging' : 'trip.petrol')}
              sen={cost.energySen * times}
            />
            <Sum title={t('trip.toll')} sen={cost.tollSen * times} />
            <Sum
              title={t(both ? 'trip.bothWays' : 'trip.oneWay')}
              sen={cost.totalSen * times}
              strong
            />
          </View>
          <Along
            vehicle={vehicle}
            cost={cost}
            start={start}
            end={end}
            dcSen={reference.publicCharge.dcSen}
          />
          {cost.litres !== null ? (
            <Card className="py-1.5">
              <Row
                start={<Tile group="fuel" />}
                title={
                  cost.stops === 0 ? t('trip.oneTank') : t('trip.stops', { count: cost.stops })
                }
                titleLines={2}
                detail={
                  cost.quotaLitres !== null
                    ? t('trip.usesQuota', { litres: Math.round(cost.quotaLitres * times) })
                    : t('trip.usesLitres', { litres: Math.round(cost.litres * times) })
                }
              />
            </Card>
          ) : null}
          <Other
            vehicle={vehicle}
            from={start.id}
            to={end.id}
            total={cost.totalSen}
            times={times}
            onPick={onVehicle}
          />
          <Text variant="caption" tone="ink3" center>
            {`${t('trip.hours', {
              hours: Math.floor(cost.hours),
              minutes: Math.round((cost.hours % 1) * 60),
            })}. ${vehicle.kind === 'motorcycle' ? t('trip.motoFree') : t('trip.note')}`}
          </Text>
        </>
      ) : null}
      <PlaceSheet
        open={asking !== null}
        title={t(asking === 'from' ? 'trip.from' : 'trip.toWhere')}
        places={places}
        onClose={() => setAsking(null)}
        onPick={pick}
      />
    </Screen>
  )
}

/** The highway's own green board, which is how the trip is read out loud anyway. */
function Sign({
  from,
  to,
  highway,
  km,
  onFrom,
  onTo,
}: {
  from: string
  to: string | null
  highway: string | null
  km: number | null
  onFrom: () => void
  onTo: () => void
}) {
  const { t } = useTranslation()
  return (
    <View className="rounded-[26px] p-1.5" style={{ backgroundColor: '#00694A' }}>
      <View
        className="gap-1 rounded-[20px] px-4 py-3.5"
        style={{ borderWidth: 2.5, borderColor: '#FFFFFF' }}
      >
        <View className="flex-row items-center justify-between">
          <Press
            onPress={onFrom}
            accessibilityLabel={`${t('trip.from')}, ${from}`}
            className="flex-row items-center gap-1.5"
          >
            <Text variant="small" color="#FFFFFF">
              {t('trip.towards', { place: from })}
            </Text>
            <Icon name="caret-down-bold" size={13} color="#FFFFFF" />
          </Press>
          {highway ? (
            <View className="rounded-[8px] bg-white px-2 py-0.5">
              <Text variant="small" color="#00694A">
                {highway}
              </Text>
            </View>
          ) : null}
        </View>
        <Press
          onPress={onTo}
          accessibilityLabel={`${t('trip.to')}, ${to ?? ''}`}
          className="flex-row items-end justify-between gap-3"
        >
          <Text
            variant="title"
            color="#FFFFFF"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ flex: 1 }}
          >
            {to ?? t('trip.toWhere')}
          </Text>
          {km !== null ? (
            <Num
              variant="heading"
              value={formatKm(km)}
              unit="km"
              color="#FFFFFF"
              unitColor="#FFFFFF"
            />
          ) : null}
        </Press>
      </View>
    </View>
  )
}

function Sum({ title, sen, strong }: { title: string; sen: number; strong?: boolean }) {
  const { color } = useTheme()
  return (
    <View
      className="flex-1 gap-1.5 rounded-[22px] px-3.5 py-3.5"
      style={{ backgroundColor: strong ? color.cta : color.card }}
      accessible
      accessibilityLabel={`${title}, ${formatRm(sen)}`}
    >
      <Text variant="caption" color={strong ? color['on-cta'] : color.ink2} numberOfLines={1}>
        {title}
      </Text>
      <Money
        sen={sen}
        color={strong ? color['on-cta'] : color.ink}
        unitColor={strong ? color['on-cta'] : undefined}
      />
    </View>
  )
}

/** The stops on the way: at their real KM markers, or with the battery left at each. */
function Along({
  vehicle,
  cost,
  start,
  end,
  dcSen,
}: {
  vehicle: Vehicle
  cost: NonNullable<ReturnType<typeof planTrip>>
  start: Place
  end: Place
  dcSen: number
}) {
  const { t } = useTranslation()
  const { color } = useTheme()
  const { route, ev } = cost
  const peak = useMemo(() => claimedFor(vehicle)?.engine.dc ?? 60, [vehicle])
  if (ev) {
    const line = (
      key: string,
      name: string,
      detail: string | null,
      percent: number,
      charge?: { from: number; to: number },
    ) => {
      const minutes = charge
        ? chargeStopMinutes(vehicle, charge.from, charge.to, Math.min(peak, 100))
        : 0
      const sen = charge
        ? ((charge.to - charge.from) / 100) * ((vehicle.battery_wh ?? 0) / 1000) * dcSen
        : 0
      const tick = (p: number) => Math.round((p / 100) * 24)
      return (
        <View key={key} className="flex-row items-start gap-3 py-3">
          <View className="flex-1 gap-1">
            <Text variant="label" numberOfLines={1}>
              {name}
            </Text>
            {detail ? (
              <Text variant="support" tone="ink2">
                {detail}
              </Text>
            ) : null}
            {charge ? (
              <Tag
                light="amber"
                icon="lightning-fill"
                title={t('trip.chargeHere', { minutes, amount: formatRm(sen) })}
              />
            ) : null}
          </View>
          <View style={{ width: 132 }} className="items-end gap-1">
            <Ticks
              total={24}
              height={20}
              runs={
                charge
                  ? [
                      { count: Math.max(1, tick(charge.from)), color: color.tick },
                      { count: tick(charge.to) - tick(charge.from), color: color.fuel },
                    ]
                  : [
                      {
                        count: Math.max(percent > 0 ? 1 : 0, tick(percent)),
                        color: percent < 15 ? color.bad : color.tick,
                      },
                    ]
              }
            />
            <Text variant="small">
              {charge ? `${charge.from}% – ${charge.to}%` : `${percent}%`}
            </Text>
          </View>
        </View>
      )
    }
    // Every stop on a long road is a long list. The ones that matter stay.
    const keep = ev.levels.filter((l, i, all) => {
      if (!l.stop) return false
      const charging = ev.charges.some((c) => c.stop === l.stop)
      return charging || all.length <= 7 || i % Math.ceil(all.length / 5) === 0
    })
    return (
      <Card className="py-1">
        {line('start', start.name, t('trip.from100'), 100)}
        {keep.map((l) => {
          const charge = ev.charges.find((c) => c.stop === l.stop)
          return (
            <View key={l.stop?.stop.id}>
              <Divider />
              {line(
                l.stop?.stop.id ?? '',
                l.stop?.stop.name ?? '',
                l.stop?.stop.km != null ? `KM ${l.stop.stop.km.toFixed(1)}` : `${l.stop?.atKm} km`,
                l.percent,
                charge ? { from: charge.fromPercent, to: charge.toPercent } : undefined,
              )}
            </View>
          )
        })}
        <Divider />
        {line(
          'end',
          end.name,
          ev.reaches ? null : t('trip.cannot'),
          ev.levels.at(-1)?.percent ?? 0,
        )}
      </Card>
    )
  }
  const stops = route.stops.filter((s) => s.stop.type !== 'layby')
  if (!stops.length) return null
  const half = stops.reduce((a, b) =>
    Math.abs(b.atKm - route.km / 2) < Math.abs(a.atKm - route.km / 2) ? b : a,
  )
  return (
    <Card className="py-2">
      {stops.slice(0, 12).map((s) => (
        <View key={s.stop.id} className="flex-row items-center" style={{ minHeight: 62 }}>
          <View className="w-[84px] flex-row items-center justify-end gap-2 pr-4">
            <Text variant="scale">{s.stop.km !== null ? Math.round(s.stop.km) : ''}</Text>
            <View
              style={{ width: 24, height: 2.8, borderRadius: 2, backgroundColor: color.tick }}
            />
          </View>
          <View className="min-w-0 flex-1">
            <Text variant="label" numberOfLines={1}>
              {s.stop.name}
            </Text>
            <Text variant="support" tone="ink2" numberOfLines={1}>
              {[
                s.stop.km !== null ? `KM ${s.stop.km.toFixed(1)}` : `${s.atKm} km`,
                s.stop.petrol?.join(', '),
              ]
                .filter(Boolean)
                .join(', ')}
            </Text>
          </View>
          {s === half ? <Tag light="green" icon={null} title={t('trip.half')} /> : null}
        </View>
      ))}
    </Card>
  )
}

/** Whether another car in the garage would do it for less. */
function Other({
  vehicle,
  from,
  to,
  total,
  times,
  onPick,
}: {
  vehicle: Vehicle
  from: string
  to: string
  total: number
  times: number
  onPick: (vehicle: Vehicle) => void
}) {
  const other = useVehicles().find((v) => v.id !== vehicle.id && v.kind === 'car')
  return other && vehicle.kind === 'car' ? (
    <Cheaper other={other} from={from} to={to} total={total} times={times} onPick={onPick} />
  ) : null
}

function Cheaper({
  other,
  from,
  to,
  total,
  times,
  onPick,
}: {
  other: Vehicle
  from: string
  to: string
  total: number
  times: number
  onPick: (vehicle: Vehicle) => void
}) {
  const { t } = useTranslation()
  const words = useWords()
  const summary = useSummary(other)
  const quota = useQuota(useDriver(other))
  const week = usePriceWeek()
  const { reference } = useReference()
  const cost = planTrip({ from, to, vehicle: other, summary, week, quota, reference })
  const less = cost ? (total - cost.totalSen) * times : 0
  if (!cost || less < 300) return null
  return (
    <Card className="py-1.5" onPress={() => onPick(other)} label={words.vehicle(other)}>
      <Row
        start={<Tile icon="car-profile-fill" />}
        title={t('trip.evCheaper', {
          name: words.vehicle(other),
          amount: formatRmShort(Math.round(less / 100) * 100),
        })}
        titleLines={2}
        detail={formatRm(cost.totalSen * times)}
        chevron
      />
    </Card>
  )
}

function PlaceSheet({
  open,
  title,
  places,
  onClose,
  onPick,
}: {
  open: boolean
  title: string
  places: Place[]
  onClose: () => void
  onPick: (place: Place) => void
}): ReactNode {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const typed = query.trim().toLowerCase()
  const shown = places.filter(
    (p) =>
      !typed ||
      [p.name, p.state, ...(p.aliases ?? [])].some((x) => x.toLowerCase().includes(typed)),
  )
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <Field label={t('trip.search')} value={query} onChangeText={setQuery} autoCorrect={false} />
      <Card className="py-1">
        <Rows>
          {shown.slice(0, 40).map((place) => (
            <Row
              key={place.id}
              title={place.name}
              detail={place.state === place.name ? null : place.state}
              onPress={() => {
                setQuery('')
                onPick(place)
              }}
            />
          ))}
        </Rows>
      </Card>
    </Sheet>
  )
}
