import { careJobs } from '@kete/data'
import {
  type CareStatus,
  dateOf,
  formatKm,
  formatRmShort,
  officialService,
  SERVICE,
  serviceListsFor,
  servicePlansFor,
  type Vehicle,
} from '@kete/shared'
import { useRouter } from 'expo-router'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { loadServicePrices, useEntries, useSummary } from '@/data'
import { CareCard, CareLine } from '@/features/care/CareCard'
import { Parts } from '@/features/care/Parts'
import { useThisVehicle } from '@/features/useThisVehicle'
import { useWords } from '@/features/words'
import { shortDate } from '@/lib/dates'
import { joinSentences } from '@/lib/phrases'
import {
  Button,
  Card,
  Divider,
  Empty,
  Row,
  RowAmount,
  Rows,
  Screen,
  Section,
  Text,
  Tile,
  TopBar,
} from '@/ui'

export default function CareRoute() {
  const vehicle = useThisVehicle()
  return vehicle ? <Care vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

function Care({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const words = useWords()
  const router = useRouter()
  const { care } = useSummary(vehicle)
  const done = useEntries(vehicle.id).filter((e) => e.kind === 'care')
  const open = (status: CareStatus) =>
    router.push({ pathname: '/care/[id]', params: { id: status.reminder.id } })
  const [first, ...rest] = care
  const pressing = rest.filter((c) => c.urgency !== 'later')
  const later = rest.filter((c) => c.urgency === 'later')
  const price = useMemo(() => (first ? usualPrice(vehicle, first) : null), [vehicle, first])
  const official = useMemo(() => {
    const { lists, plans } = loadServicePrices()
    return serviceListsFor(vehicle, lists).length + servicePlansFor(vehicle, plans).length > 0
  }, [vehicle])
  return (
    <Screen
      face={vehicle.face === 'kuning' ? 'perak' : vehicle.face}
      bar={<TopBar title={t('care.title')} />}
      hero={
        <View className="px-3 pt-2 pb-6">
          <Parts vehicle={vehicle} care={care} onPick={open} />
        </View>
      }
      footer={
        <Button
          title={t('log.careTitle')}
          onPress={() => router.push({ pathname: '/log/care', params: { vehicle: vehicle.id } })}
        />
      }
    >
      {first ? (
        <>
          <CareCard status={first} vehicle={vehicle} onPress={() => open(first)} />
          {price ? (
            <Text variant="caption" tone="ink2" style={{ paddingHorizontal: 6, marginTop: -4 }}>
              {price.list
                ? joinSentences(
                    // The list goes by round numbers, which may not be where this one is due.
                    ...(price.visitKm === first.serviceKm
                      ? []
                      : [t('care.service', { km: formatKm(price.visitKm) })]),
                    `${t('care.listPrice')} ${formatRmShort(price.from)}`,
                    ...(price.noTax ? [t('care.noTax')] : []),
                  )
                : `${t('care.usually')} ${formatRmShort(price.from)} – ${formatRmShort(price.to)}`}
            </Text>
          ) : null}
        </>
      ) : (
        <Empty icon="wrench-fill" title={t('care.nothing')} detail={t('care.nothingDetail')} />
      )}
      {pressing.map((status) => (
        <CareCard
          key={status.reminder.id}
          status={status}
          vehicle={vehicle}
          onPress={() => open(status)}
        />
      ))}
      {later.length ? (
        <Card className="py-1">
          {later.map((status, i) => (
            <View key={status.reminder.id}>
              {i > 0 ? <Divider /> : null}
              <CareLine status={status} onPress={() => open(status)} />
            </View>
          ))}
        </Card>
      ) : null}
      {official ? (
        <Card className="py-1">
          <Row
            start={<Tile icon="coins-fill" />}
            title={t('care.prices')}
            chevron
            onPress={() =>
              router.push({ pathname: '/care/prices', params: { vehicle: vehicle.id } })
            }
          />
        </Card>
      ) : null}
      <Button
        look="quiet"
        size="md"
        icon="bell-fill"
        title={t('care.track')}
        onPress={() => router.push({ pathname: '/care/watch', params: { vehicle: vehicle.id } })}
      />
      {done.length ? (
        <Section title={t('care.history')}>
          <Card className="py-1">
            <Rows>
              {done.slice(0, 12).map((entry) => {
                const { title, detail } = words.entry(entry)
                return (
                  <Row
                    key={entry.id}
                    title={title}
                    detail={detail}
                    end={
                      <RowAmount
                        amount={entry.amount_sen ? formatRmShort(entry.amount_sen) : ''}
                        detail={shortDate(dateOf(entry.at))}
                      />
                    }
                    onPress={() =>
                      router.push({ pathname: '/entry/[id]', params: { id: entry.id } })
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

/** The maker's list price for this very service, or the usual range for the job. */
function usualPrice(
  vehicle: Vehicle,
  status: CareStatus,
):
  | { from: number; to: number; list: true; visitKm: number; noTax: boolean }
  | { from: number; to: number; list: false }
  | null {
  const { item } = status.reminder
  if (item === SERVICE && status.milestoneKm) {
    const visit = officialService(vehicle, status.milestoneKm, loadServicePrices().lists)
    if (visit) {
      const visitKm = status.milestoneKm
      return { from: visit.sen, to: visit.sen, list: true, visitKm, noTax: visit.noTax }
    }
  }
  const job = careJobs.find((j) => j.id === (item === SERVICE ? 'engine_oil' : item))
  const price = (vehicle.kind === 'motorcycle' ? job?.motorcycle : job?.car)?.price
  return price ? { from: price[0], to: price[1], list: false } : null
}
