import {
  claimants,
  claimMonth,
  dateOf,
  formatAmount,
  formatKm,
  formatRm,
  isWork,
  monthOf,
  tripClaim,
  type Vehicle,
  type WorkTrip,
} from '@kete/shared'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { blankEntry, useActions, useEntries, usePeople, usePro } from '@/data'
import { useNow } from '@/data/summary'
import { recentTrips, tripName, useUsualDriver } from '@/features/claims/trips'
import { claimHtml } from '@/features/history/html'
import { PersonSwitch } from '@/features/PersonSwitch'
import { useThisVehicle } from '@/features/useThisVehicle'
import { longDate, monthYear, shortDate } from '@/lib/dates'
import { proScreen } from '@/lib/pro'
import { sharePdf } from '@/lib/share'
import {
  Button,
  ButtonRow,
  Card,
  Dashes,
  Empty,
  Money,
  MonthSwitch,
  Paper,
  PaperLine,
  Plate,
  RoundButton,
  Row,
  RowAmount,
  Rows,
  Screen,
  Section,
  Text,
  Tile,
  TopBar,
  useToast,
} from '@/ui'

export default function ClaimsRoute() {
  const vehicle = useThisVehicle()
  return vehicle ? <Claims key={vehicle.id} vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

/** A month of driving for work, laid out as the claim it is about to become. */
function Claims({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const toast = useToast()
  const pro = usePro()
  const people = usePeople(vehicle.garage_id)
  const usual = useUsualDriver(vehicle)
  const { write, saveEntry } = useActions()
  const thisMonth = monthOf(useNow())
  const params = useLocalSearchParams<{ month?: string }>()
  const [month, setMonth] = useState(params.month ?? thisMonth)
  const entries = useEntries(vehicle.id)
  const [picked, setPicked] = useState<string | null>(null)
  const drivers = useMemo(
    () => ({ all: people.map((p) => p.id), usual: usual?.id ?? null }),
    [people, usual],
  )
  // One claim is one person's, because one person signs it.
  const claiming = useMemo(() => {
    const ids = claimants(entries, month, drivers)
    return people.filter((p) => ids.includes(p.id))
  }, [entries, month, drivers, people])
  const driver =
    claiming.find((p) => p.id === picked) ??
    claiming.find((p) => p.id === usual?.id) ??
    claiming[0] ??
    usual
  const claim = useMemo(
    () => claimMonth(entries, month, { ...drivers, who: driver?.id ?? null }),
    [entries, month, drivers, driver],
  )
  const again = useMemo(() => recentTrips(entries.filter(isWork), 3), [entries])
  const name = (trip: WorkTrip) => tripName(trip) ?? t('kinds.work')

  const repeat = (trip: WorkTrip) => {
    const entry = {
      ...blankEntry(vehicle, driver),
      kind: 'work' as const,
      detail: { ...trip.detail, rate_sen: vehicle.claim_sen ?? trip.detail.rate_sen },
    }
    saveEntry(entry, [], 'again')
    setMonth(thisMonth)
    toast({
      title: t('claims.logged'),
      action: {
        title: t('undo'),
        onPress: () => write({ table: 'entry', del: { id: entry.id, garage_id: entry.garage_id } }),
      },
    })
  }
  const share = () => {
    if (!pro) {
      router.push(proScreen('claims'))
      return
    }
    const html = claimHtml({
      plate: vehicle.plate,
      title: t('claims.paperTitle', { month: monthYear(month) }),
      facts: [
        ...(driver ? ([[t('claims.driver'), driver.name]] as [string, string][]) : []),
        [t('claims.distance'), `${formatKm(claim.km)} km`],
        [t('receipt.total'), formatRm(claim.totalSen)],
      ],
      heads: [
        t('log.when'),
        t('claims.trip'),
        'km',
        t('claims.perKm'),
        t('claims.extras'),
        t('receipt.total'),
      ],
      rows: claim.trips.map((trip) => ({
        cells: [
          shortDate(dateOf(trip.at)),
          name(trip),
          formatKm(trip.detail.km),
          trip.detail.rate_sen === null ? '' : formatAmount(trip.detail.rate_sen),
          trip.detail.extras_sen ? formatAmount(trip.detail.extras_sen) : '',
          formatAmount(tripClaim(trip).totalSen),
        ],
        under: tripName(trip) === trip.detail.purpose ? null : (trip.detail.purpose ?? null),
      })),
      total: [t('receipt.total'), formatRm(claim.totalSen)],
      sign: [t('claims.signed'), t('claims.approved')],
    })
    void sharePdf(`${vehicle.plate.replace(/\s+/g, '-')}-${month}.pdf`, html)
  }
  const add = () => router.push({ pathname: '/log/work', params: { vehicle: vehicle.id } })
  return (
    <Screen
      bar={<TopBar title={t('claims.title')} />}
      footer={
        <ButtonRow>
          <View className="flex-1">
            <Button title={t('claims.add')} icon="plus-bold" onPress={add} />
          </View>
          {claim.trips.length ? (
            <RoundButton
              size={58}
              look="quiet"
              icon="export-bold"
              label={t('cost.sharePdf')}
              onPress={share}
            />
          ) : null}
        </ButtonRow>
      }
    >
      <MonthSwitch month={month} onChange={setMonth} max={thisMonth} />
      <PersonSwitch people={claiming} value={driver?.id ?? ''} onChange={setPicked} />
      {claim.trips.length ? (
        <>
          <View className="gap-1 px-1 pb-1">
            <Money sen={claim.totalSen} variant="large" />
            <Text tone="ink2">
              {[
                t('claims.trips', { count: claim.trips.length }),
                `${formatKm(claim.km)} km`,
                claim.extrasSen
                  ? t('claims.extrasOf', { amount: formatRm(claim.extrasSen) })
                  : null,
              ]
                .filter(Boolean)
                .join(', ')}
            </Text>
          </View>
          {claim.trips.some((trip) => trip.detail.rate_sen === null) ? (
            <Text variant="support" tone="yellow-text" style={{ paddingHorizontal: 4 }}>
              {t('claims.noRate')}
            </Text>
          ) : null}
          <Paper>
            <View className="flex-row items-center justify-between">
              <Text variant="fact" tone="paper-ink">
                {t('claims.title')}
              </Text>
              <Plate plate={vehicle.plate} ev={vehicle.ev_plate} size="sm" />
            </View>
            {claim.trips.map((trip) => (
              <Pressable
                key={trip.id}
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/log/work', params: { id: trip.id } })}
              >
                <Dashes />
                <PaperLine title={name(trip)} value={formatAmount(tripClaim(trip).totalSen)} />
                <Text variant="scale" tone="paper-ink2" style={{ fontSize: 15, lineHeight: 21 }}>
                  {`${longDate(dateOf(trip.at))}, ${formatKm(trip.detail.km)} km`}
                </Text>
              </Pressable>
            ))}
            <Dashes />
            <PaperLine strong title={t('receipt.total')} value={formatRm(claim.totalSen)} />
          </Paper>
        </>
      ) : (
        <Empty icon="briefcase-fill" title={t('claims.empty')} detail={t('claims.emptyDetail')} />
      )}
      {again.length ? (
        <Section title={t('claims.again')}>
          <Card className="py-1">
            <Rows>
              {again.map((trip) => (
                <Row
                  key={trip.id}
                  start={<Tile icon="briefcase-fill" />}
                  title={name(trip)}
                  detail={`${formatKm(trip.detail.km)} km`}
                  end={<RowAmount amount={t('claims.today')} />}
                  onPress={() => repeat(trip)}
                />
              ))}
            </Rows>
          </Card>
        </Section>
      ) : null}
    </Screen>
  )
}
