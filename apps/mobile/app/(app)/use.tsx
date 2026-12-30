import {
  againstAverage,
  averageKmPerKwh,
  averageKmPerL,
  basisOf,
  chargeShares,
  dateOf,
  formatKm,
  formatKwh,
  isFill,
  litrePrice,
  litresPer100,
  monthlyKmPerKwh,
  monthlyUse,
  monthOf,
  shareTicks,
  shiftMonth,
  summarise,
  type Vehicle,
} from '@kete/shared'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import {
  claimedFor,
  useActions,
  useEntries,
  useHasBudi,
  usePriceWeek,
  useSummary,
  useVehicles,
} from '@/data'
import { ThirstNotice } from '@/features/insights/Insights'
import { MARK_TONE, signed } from '@/features/logbook/figures'
import { useThisVehicle } from '@/features/useThisVehicle'
import { useWords } from '@/features/words'
import { monthLetter, monthName, shortDate } from '@/lib/dates'
import { joinPhrases, joinSentences } from '@/lib/phrases'
import { type Role, useTheme } from '@/theme'
import {
  Button,
  Card,
  DashChart,
  Empty,
  Icon,
  Num,
  Row,
  Rows,
  Screen,
  Section,
  Segmented,
  Text,
  Ticks,
  TopBar,
} from '@/ui'

export default function UseRoute() {
  const vehicle = useThisVehicle()
  if (!vehicle) return <Screen bar={<TopBar />} />
  return vehicle.power === 'ev' ? <EnergyUse vehicle={vehicle} /> : <FuelUse vehicle={vehicle} />
}

/** The last twelve months, with a gap for a month that has no figure. */
function useMonths(values: { month: string; value: number }[]) {
  return useMemo(() => {
    const now = monthOf(Date.now())
    const by = new Map(values.map((v) => [v.month, v.value]))
    return Array.from({ length: 12 }, (_, i) => {
      const month = shiftMonth(now, i - 11)
      return { month, value: by.get(month) ?? null }
    })
  }, [values])
}

function Chart({
  title,
  values,
  units,
  empty,
  about,
}: {
  title: string
  values: { month: string; value: number }[]
  /** The figure both ways up. The first is better when high, the second when low. */
  units: [{ key: string; title: string }, { key: string; title: string }]
  empty: string
  /** The figures rest on estimates. */
  about?: boolean
}) {
  const { t } = useTranslation()
  const { color } = useTheme()
  const [unit, setUnit] = useState(units[0].key)
  const flipped = unit === units[1].key
  const months = useMonths(values)
  const shown = months.map((m) => ({
    ...m,
    value: m.value === null ? null : flipped ? litresPer100(m.value) : m.value,
  }))
  const last = shown.findLast((m) => m.value !== null)
  if (!last || last.value === null) return <Empty icon="gauge-fill" title={title} detail={empty} />
  const named = units.find((u) => u.key === unit)?.title ?? ''
  const spoken = (value: number) =>
    [about && t('about'), value.toFixed(1), named].filter(Boolean).join(' ')
  const known = months.flatMap((m) => (m.value === null ? [] : [m.value]))
  const latest = months.findLast((m) => m.value !== null)?.value ?? 0
  const verdict =
    about || known.length < 3
      ? null
      : latest >= Math.max(...known)
        ? 'best'
        : latest <= Math.min(...known)
          ? 'worst'
          : 'usual'
  return (
    <Card className="gap-5">
      <View>
        <View className="flex-row items-center justify-between">
          <Text tone="ink2">{monthName(last.month)}</Text>
          <Segmented
            size="sm"
            value={unit}
            onChange={setUnit}
            options={units.map((u) => ({ value: u.key, title: u.title }))}
          />
        </View>
        <Num
          variant="number"
          before={about ? '~' : undefined}
          value={last.value.toFixed(1)}
          unit={named}
          // A screen reader would say "tilde".
          accessibilityLabel={spoken(last.value)}
        />
        {verdict ? (
          <Text variant="small" color={verdict === 'best' ? color.ok : color.ink2}>
            {t(`use.${verdict}`)}
          </Text>
        ) : null}
      </View>
      <DashChart
        better={flipped ? 'low' : 'high'}
        about={about}
        format={(v) => v.toFixed(1)}
        points={shown.map((m) => ({
          key: m.month,
          label: monthLetter(m.month),
          value: m.value,
          spoken: `${monthName(m.month)}, ${m.value === null ? '–' : spoken(m.value)}`,
        }))}
      />
    </Card>
  )
}

function FuelUse({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const { write } = useActions()
  const { tanks, estimates } = useSummary(vehicle)
  const entries = useEntries(vehicle.id)
  const basis = useMemo(() => basisOf(tanks, estimates), [tanks, estimates])
  const about = basis.estimated && basis.tanks.length > 0
  const average = averageKmPerL(basis.tanks)
  const brochure = useMemo(() => claimedFor(vehicle)?.engine.kmPerL ?? null, [vehicle])
  const values = useMemo(
    () => monthlyUse(basis.tanks).map((m) => ({ month: m.month, value: m.kmPerL })),
    [basis],
  )
  const recent = [
    ...tanks.map((tank) => ({ tank, estimated: false })),
    ...estimates.map((tank) => ({ tank, estimated: true })),
  ]
    .sort((a, b) => b.tank.at - a.tank.at)
    .slice(0, 14)
  return (
    <Screen
      bar={<TopBar title={t('use.fuelTitle')} />}
      footer={
        basis.tanks.length === 0 ? (
          <Button title={t('log.fillTitle')} onPress={() => router.push('/log/fuel')} />
        ) : undefined
      }
    >
      <Chart
        title={t('use.fuelTitle')}
        values={values}
        units={[
          { key: 'kml', title: 'km/L' },
          { key: 'l100', title: 'L/100' },
        ]}
        empty={t('use.needMore')}
        about={about}
      />
      <ThirstNotice vehicle={vehicle} />
      {average && brochure ? <Brochure value={average} about={about} brochure={brochure} /> : null}
      {recent.length ? (
        <Section title={t('use.everyTank')}>
          <Card className="py-1">
            <Rows>
              {recent.map(({ tank, estimated }) => {
                const entry = entries.find((e) => e.id === tank.entryId)
                const { by, mark } = againstAverage(tank.kmPerL, estimated ? null : average)
                return (
                  <Row
                    key={tank.entryId}
                    title={entry?.place_name ?? shortDate(dateOf(tank.at))}
                    detail={
                      tank.suspect
                        ? joinSentences(
                            t(
                              tank.suspect === 'missed_fill'
                                ? 'use.missing'
                                : 'logbook.checkOdometer',
                            ),
                            t('use.left'),
                          )
                        : joinPhrases(
                            shortDate(dateOf(tank.at)),
                            t('use.overKm', { km: formatKm(tank.km) }),
                          )
                    }
                    detailTone={tank.suspect ? 'yellow-text' : 'ink2'}
                    onPress={() =>
                      router.push({ pathname: '/entry/[id]', params: { id: tank.entryId } })
                    }
                    end={
                      tank.suspect === 'missed_fill' && entry?.kind === 'fuel' ? (
                        <Button
                          size="sm"
                          look="quiet"
                          title={t('log.missedYes')}
                          onPress={() =>
                            write({
                              table: 'entry',
                              put: { ...entry, detail: { ...entry.detail, missed_before: true } },
                            })
                          }
                        />
                      ) : (
                        <View className="items-end">
                          <Text variant="fact">{`${estimated ? '~' : ''}${tank.kmPerL.toFixed(1)}`}</Text>
                          {by !== 0 ? (
                            <Text variant="small" tone={MARK_TONE[mark]}>
                              {signed(by)}
                            </Text>
                          ) : null}
                        </View>
                      )
                    }
                  />
                )
              })}
            </Rows>
          </Card>
        </Section>
      ) : null}
    </Screen>
  )
}

/** Where this driver's figure falls against what the maker printed. */
function Brochure({ value, about, brochure }: { value: number; about: boolean; brochure: number }) {
  const { t } = useTranslation()
  const { color } = useTheme()
  const top = Math.max(value, brochure) * 1.08
  const bottom = Math.min(value, brochure) * 0.5
  const at = (v: number) => Math.round(((v - bottom) / (top - bottom)) * 59)
  const you = at(value)
  const book = at(brochure)
  const [a, b] = you < book ? [you, book] : [book, you]
  const mine = { count: 1, color: color.fuel }
  const theirs = { count: 1, color: color.tick }
  return (
    <Card className="gap-3">
      <View className="flex-row items-center justify-between">
        <Text variant="small">{`${t('use.you')} ${about ? '~' : ''}${value.toFixed(1)}`}</Text>
        <Text variant="small" tone="ink2">
          {t('use.brochure', { value: brochure.toFixed(1) })}
        </Text>
      </View>
      <Ticks
        total={60}
        height={28}
        stroke={3.4}
        runs={[
          { count: a, color: color['tick-off'] },
          you <= book ? mine : theirs,
          { count: Math.max(0, b - a - 1), color: color['tick-off'] },
          ...(a === b ? [] : [you <= book ? theirs : mine]),
        ]}
      />
    </Card>
  )
}

function EnergyUse({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const words = useWords()
  const { color } = useTheme()
  const { legs, kmPerKwh } = useSummary(vehicle)
  const entries = useEntries(vehicle.id)
  const petrol = useVehicles().find((v) => v.kind === 'car' && v.power !== 'ev' && v.grade !== null)
  const values = useMemo(
    () => monthlyKmPerKwh(legs).map((m) => ({ month: m.month, value: m.kmPerKwh })),
    [legs],
  )
  const shares = chargeShares(entries, averageKmPerKwh(legs) ?? kmPerKwh.value)
  const total = shares.reduce((sum, s) => sum + s.energyWh, 0)
  const atHome = shares.find((s) => s.place === 'home')
  const roles: Record<string, Role> = { home: 'fuel', ac: 'toll', dc: 'tick' }
  const ticks = shareTicks(
    shares.map((s) => s.energyWh),
    50,
  )
  return (
    <Screen bar={<TopBar title={t('use.energyTitle')} />}>
      {shares.length ? <PerKm shares={shares} petrol={petrol ?? null} /> : null}
      <Chart
        title={t('use.energyTitle')}
        values={values}
        units={[
          { key: 'kmkwh', title: 'km/kWh' },
          { key: 'k100', title: '/100 km' },
        ]}
        empty={t('use.needMoreEv')}
      />
      {total > 0 ? (
        <Card className="gap-3.5">
          <View className="flex-row items-center justify-between">
            <Text variant="label">
              {t('use.share', { percent: Math.round(((atHome?.energyWh ?? 0) / total) * 100) })}
            </Text>
            <Text variant="support" tone="ink2">
              {formatKwh(total, 0)} kWh
            </Text>
          </View>
          <Ticks
            total={50}
            height={28}
            runs={shares.map((s, i) => ({
              count: ticks[i] ?? 0,
              color: color[roles[s.place] ?? 'tick'],
            }))}
          />
          <View className="flex-row gap-4">
            {shares.map((s) => (
              <View key={s.place} className="flex-row items-center gap-1.5">
                <View
                  className="rounded-full"
                  style={{ width: 4, height: 16, backgroundColor: color[roles[s.place] ?? 'tick'] }}
                />
                <Text variant="small">{t(`places.${s.place}`)}</Text>
              </View>
            ))}
          </View>
        </Card>
      ) : null}
      <Card className="py-1">
        <Rows>
          <Row
            start={<Icon name="house-simple-fill" size={24} />}
            title={t('home.title')}
            chevron
            onPress={() =>
              router.push({ pathname: '/home-charge', params: { vehicle: vehicle.id } })
            }
          />
          <Row
            start={<Icon name="charging-station-fill" size={24} />}
            title={t('use.chargeTime')}
            chevron
            onPress={() => router.push({ pathname: '/charging', params: { vehicle: vehicle.id } })}
          />
        </Rows>
      </Card>
      <Text variant="caption" tone="ink3" center>
        {words.vehicle(vehicle)}
      </Text>
    </Screen>
  )
}

/** What a kilometre costs by where it was charged, beside the petrol car in the same garage. */
function PerKm({
  shares,
  petrol,
}: {
  shares: ReturnType<typeof chargeShares>
  petrol: Vehicle | null
}) {
  const { t } = useTranslation()
  const words = useWords()
  const { color } = useTheme()
  const week = usePriceWeek()
  const name = petrol ? words.vehicle(petrol) : ''
  const lines: { key: string; title: string; sen: number; role: Role }[] = shares.flatMap((s) =>
    s.senPerKm === null
      ? []
      : [
          {
            key: s.place,
            title: t(s.place === 'home' ? 'use.home' : s.place === 'ac' ? 'use.slow' : 'use.fast'),
            sen: s.senPerKm,
            role: s.place === 'home' ? ('fuel' as const) : ('tick' as const),
          },
        ],
  )
  const { sen, marketSen } = litrePrice(
    week,
    petrol?.grade ?? '95',
    petrol?.region,
    useHasBudi(petrol),
  )
  const other = usePetrolLine(petrol, sen)
  if (other !== null) {
    lines.push({
      key: 'petrol',
      title: t(
        petrol?.grade === 'diesel'
          ? 'use.onDiesel'
          : petrol?.grade === '95' && marketSen !== null
            ? 'use.onBudi'
            : 'use.onMarket',
        { name },
      ),
      sen: other,
      role: 'tick',
    })
  }
  lines.sort((a, b) => a.sen - b.sen)
  const most = Math.max(...lines.map((l) => l.sen), 1) * 1.12
  const fast = lines.find((l) => l.key === 'dc')
  const headline =
    fast && other !== null && fast.sen > other
      ? t('use.fastLoses', { name })
      : lines[0]?.key === 'home'
        ? t('use.homeWins')
        : t('use.perCost')
  return (
    <Card className="gap-4">
      <Text variant="fact">{headline}</Text>
      {lines.map((line) => (
        <View key={line.key} className="gap-2">
          <View className="flex-row items-center justify-between">
            <Text tone="ink2" numberOfLines={1} style={{ flex: 1 }}>
              {line.title}
            </Text>
            <Num value={line.sen.toFixed(1)} unit="sen" variant="label" />
          </View>
          <Ticks
            total={50}
            height={24}
            runs={[
              { count: Math.max(1, Math.round((line.sen / most) * 50)), color: color[line.role] },
            ]}
          />
        </View>
      ))}
    </Card>
  )
}

/** What the petrol car costs a kilometre, from its own tanks and what its driver has been paying. */
function usePetrolLine(petrol: Vehicle | null, senPerLitre: number): number | null {
  const entries = useEntries(petrol?.id)
  return useMemo(() => {
    if (!petrol) return null
    const { kmPerL } = summarise({
      vehicle: petrol,
      entries,
      reminders: [],
      now: Date.now(),
      claimed: { kmPerL: claimedFor(petrol)?.engine.kmPerL },
    })
    const fills = entries.filter(isFill).slice(0, 8)
    const litres = fills.reduce((sum, e) => sum + e.detail.litres_ml, 0) / 1000
    const paid = fills.reduce((sum, e) => sum + e.amount_sen, 0)
    return (litres > 0 ? paid / litres : senPerLitre) / kmPerL.value
  }, [petrol, entries, senPerLitre])
}
