import {
  ALL_PARTS,
  formatAmount,
  formatKm,
  formatRm,
  formatRmShort,
  nextVisit,
  planEachSen,
  planYears,
  type ServicePlan,
  type ServicePriceList,
  type ServiceVisit,
  serviceListFits,
  serviceListsFor,
  servicePlansFor,
  serviceVisits,
  type Vehicle,
  visitNote,
} from '@kete/shared'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Linking, View } from 'react-native'
import { loadServicePrices, useSummary } from '@/data'
import { BillSheet } from '@/features/care/BillSheet'
import { useThisVehicle } from '@/features/useThisVehicle'
import { useWords } from '@/features/words'
import { longDate } from '@/lib/dates'
import {
  Button,
  Card,
  Chip,
  ChipWrap,
  Empty,
  FinePrint,
  Press,
  Row,
  RowAmount,
  Rows,
  Screen,
  Section,
  Tag,
  Text,
  TopBar,
} from '@/ui'

export default function PricesRoute() {
  const vehicle = useThisVehicle()
  return vehicle ? <Prices key={vehicle.id} vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

/** `1.5 CVT, 2022–`, with whatever of the two the maker gives. */
function listName({ name, from, to, model }: ServicePriceList): string {
  const years = from ? (from === to ? String(from) : `${from}–${to ?? ''}`) : ''
  return [name || model, years].filter(Boolean).join(', ')
}

/** The likeliest come first, so the rest of a long list can wait behind a chip. */
const SHOWN = 6

/** What the maker charges for every service, to hold a workshop's bill against. */
function Prices({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const words = useWords()
  const { odo } = useSummary(vehicle)
  const { checked, lists: all, plans: sold } = loadServicePrices()
  const lists = useMemo(() => serviceListsFor(vehicle, all), [vehicle, all])
  const plans = useMemo(() => servicePlansFor(vehicle, sold), [vehicle, sold])
  const [picked, setPicked] = useState(0)
  const [everyList, setEveryList] = useState(false)
  const [open, setOpen] = useState<ServiceVisit | null>(null)
  const list = lists[picked] ?? lists[0]
  const visits = useMemo(() => (list ? serviceVisits(list) : []), [list])
  const shown = list ?? plans[0]
  if (!shown) {
    return (
      <Screen bar={<TopBar title={t('care.prices')} />}>
        <Empty icon="wrench-fill" title={t('care.noPrices')} />
      </Screen>
    )
  }
  const next = nextVisit(visits, odo.km)
  const jobs = (visit: ServiceVisit) => {
    const known = visit.parts.flatMap((p) => (p.job ? [words.job(p.job)] : []))
    const others = visit.parts.flatMap((p) => (p.name === ALL_PARTS ? [] : [p.name]))
    return [...new Set(known.length ? known : others)].join(', ')
  }
  return (
    <Screen bar={<TopBar title={t('care.prices')} />}>
      <View className="gap-1 px-1 pt-1">
        <Text variant="title" accessibilityRole="header">
          {[shown.make, shown.model].join(' ')}
        </Text>
        <Text variant="support" tone="ink2">
          {t('care.pricesNote', { make: shown.make })}
        </Text>
      </View>
      {lists.length > 1 ? (
        <Section title={t('care.whichOne')}>
          <ChipWrap>
            {(everyList ? lists : lists.slice(0, SHOWN)).map((l, i) => (
              <Chip
                key={`${l.source}${l.name}${l.from}`}
                title={listName(l)}
                on={l === list}
                onPress={() => setPicked(i)}
              />
            ))}
            {!everyList && lists.length > SHOWN ? (
              <Chip
                title={t('care.otherLists', { count: lists.length - SHOWN })}
                on={false}
                onPress={() => setEveryList(true)}
              />
            ) : null}
          </ChipWrap>
        </Section>
      ) : null}
      {list && picked === 0 && !serviceListFits(vehicle, list) ? (
        <FinePrint icon="info-fill" title={t('care.nearest')} />
      ) : null}
      {list ? (
        <Card className="py-1">
          <View className="flex-row justify-between py-2.5">
            <Text variant="caption" tone="ink3">
              {t('care.at')}
            </Text>
            <Text variant="caption" tone="ink3">
              RM
            </Text>
          </View>
          <Rows>
            {visits.map((visit, i) => {
              const km = t('km', { km: formatKm(visit.km) })
              const price = visit.sen ? formatRm(visit.sen) : t('care.free')
              return (
                <Press
                  key={visit.km}
                  feel="tick"
                  onPress={() => setOpen(visit)}
                  accessibilityLabel={[
                    i === next ? t('care.next') : '',
                    km,
                    visit.months ? t('months', { count: visit.months }) : '',
                    price,
                    jobs(visit) || (visitNote(visit) === 'check' ? t('care.checkOnly') : ''),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  className="min-h-[64px] flex-row items-start gap-3 py-3"
                >
                  <View className="min-w-0 flex-1 gap-0.5">
                    <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
                      <Text variant="label">{km}</Text>
                      {visit.months ? (
                        <Text variant="support" tone="ink3">
                          {t('months', { count: visit.months })}
                        </Text>
                      ) : null}
                      {i === next ? <Tag light="blue" icon={null} title={t('care.next')} /> : null}
                    </View>
                    {jobs(visit) || visitNote(visit) === 'check' ? (
                      <Text variant="support" tone="ink2">
                        {jobs(visit) || t('care.checkOnly')}
                      </Text>
                    ) : null}
                  </View>
                  <Text variant="label">{visit.sen ? formatAmount(visit.sen) : price}</Text>
                </Press>
              )
            })}
          </Rows>
        </Card>
      ) : null}
      {plans.length ? <Plans plans={plans} /> : null}
      <View className="gap-2 px-1">
        <FinePrint
          icon="info-fill"
          title={
            shown.date?.length === 10
              ? t('care.priceFrom', { date: longDate(shown.date) })
              : t('care.priceChecked', { date: longDate(checked) })
          }
        />
        {list?.extra ? (
          <FinePrint
            icon="info-fill"
            title={t('care.extra', { jobs: list.extra.map((job) => words.job(job)).join(', ') })}
          />
        ) : null}
        {shown.noTax ? <FinePrint icon="info-fill" title={t('care.noTax')} /> : null}
      </View>
      <Button
        look="quiet"
        size="md"
        title={t('care.source')}
        onPress={() => void Linking.openURL(shown.source)}
      />
      <BillSheet visit={open} onClose={() => setOpen(null)} />
    </Screen>
  )
}

/** Servicing sold for some years at one price. */
function Plans({ plans }: { plans: readonly ServicePlan[] }) {
  const { t } = useTranslation()
  const words = useWords()
  const span = (plan: ServicePlan) => {
    const years = planYears(plan)
    const age = years ? t('care.years', { count: years }) : ''
    if (plan.fromKm && plan.toKm)
      return t('care.planSpan', { from: formatKm(plan.fromKm), to: formatKm(plan.toKm), age })
    return plan.toKm ? t('care.planUntil', { months: age, km: formatKm(plan.toKm) }) : age
  }
  const only = plans[0]?.only
  return (
    <Section title={t('care.plans')}>
      <Card className="py-1">
        <Rows>
          {plans.map((plan) => {
            const count = plan.services ? t('care.planServices', { count: plan.services }) : null
            const each = planEachSen(plan)
            const jobs = plan.jobs?.map((job) => words.job(job)).join(', ')
            return (
              <Row
                key={`${plan.name}${plan.sen}${plan.months}${plan.from}`}
                title={plan.name}
                titleLines={2}
                detail={[[count, span(plan)].filter(Boolean).join(', '), jobs]
                  .filter(Boolean)
                  .join('\n')}
                detailLines={5}
                end={
                  <RowAmount
                    amount={formatRmShort(plan.sen)}
                    detail={each ? t('care.planEach', { amount: formatRmShort(each) }) : undefined}
                  />
                }
              />
            )
          })}
        </Rows>
      </Card>
      <Text variant="caption" tone="ink2" style={{ paddingHorizontal: 4 }}>
        {[
          t('care.planNote'),
          only === 'new' && t('care.planNew'),
          only === 'beforeFreeEnds' && t('care.planBeforeFreeEnds'),
        ]
          .filter(Boolean)
          .join(' ')}
      </Text>
    </Section>
  )
}
