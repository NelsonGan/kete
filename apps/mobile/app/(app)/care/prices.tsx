import {
  ALL_PARTS,
  formatKm,
  formatRm,
  formatRmShort,
  nextVisit,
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
import { View } from 'react-native'
import { loadServicePrices, useSummary } from '@/data'
import { AboutPrices } from '@/features/care/AboutPrices'
import { BillSheet } from '@/features/care/BillSheet'
import { PlanSheet, usePlanSpan } from '@/features/care/PlanSheet'
import { useThisVehicle } from '@/features/useThisVehicle'
import { useWords } from '@/features/words'
import { joinList } from '@/lib/phrases'
import {
  Card,
  Empty,
  FinePrint,
  PickField,
  Press,
  Radio,
  Row,
  Rows,
  Screen,
  Section,
  Sheet,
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

/** What the maker charges for every service, to hold a workshop's bill against. */
function Prices({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const words = useWords()
  const { odo } = useSummary(vehicle)
  const { lists: all, plans: sold } = loadServicePrices()
  const lists = useMemo(() => serviceListsFor(vehicle, all), [vehicle, all])
  const plans = useMemo(() => servicePlansFor(vehicle, sold), [vehicle, sold])
  const [picked, setPicked] = useState(0)
  const [choosing, setChoosing] = useState(false)
  const [asking, setAsking] = useState(false)
  const [visit, setVisit] = useState<ServiceVisit | null>(null)
  const [plan, setPlan] = useState<ServicePlan | null>(null)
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
  return (
    <Screen
      bar={
        <TopBar
          center={
            <View className="items-center">
              <Text variant="label" numberOfLines={1} accessibilityRole="header">
                {[shown.make, shown.model].join(' ')}
              </Text>
              <Text variant="caption" tone="ink2">
                {t('care.prices')}
              </Text>
            </View>
          }
          action={{
            icon: 'info-fill',
            label: t('care.aboutPrices'),
            onPress: () => setAsking(true),
          }}
        />
      }
    >
      {list && lists.length > 1 ? (
        <PickField
          label={t('care.version')}
          value={listName(list)}
          onPress={() => setChoosing(true)}
        />
      ) : null}
      {list && picked === 0 && !serviceListFits(vehicle, list) ? (
        <FinePrint icon="info-fill" title={t('care.nearest')} />
      ) : null}
      {list ? <Visits visits={visits} km={odo.km} onPick={setVisit} /> : null}
      {/* These change what a driver pays, so they are not left behind the button. */}
      {list?.extra ? (
        <FinePrint
          icon="info-fill"
          title={t('care.extra', { jobs: joinList(list.extra.map((job) => words.job(job))) })}
        />
      ) : null}
      {shown.noTax ? <FinePrint icon="info-fill" title={t('care.noTax')} /> : null}
      {plans.length ? <Plans plans={plans} onPick={setPlan} /> : null}
      <Sheet open={choosing} onClose={() => setChoosing(false)} title={t('care.version')}>
        <Card className="py-1">
          <Rows>
            {lists.map((l, i) => (
              <Row
                key={`${l.source}${l.name}${l.from}`}
                title={listName(l)}
                titleLines={2}
                selected={l === list}
                end={<Radio on={l === list} />}
                onPress={() => {
                  setPicked(i)
                  setChoosing(false)
                }}
              />
            ))}
          </Rows>
        </Card>
      </Sheet>
      <AboutPrices about={shown} open={asking} onClose={() => setAsking(false)} />
      <BillSheet visit={visit} onClose={() => setVisit(null)} />
      <PlanSheet plan={plan} onClose={() => setPlan(null)} />
    </Screen>
  )
}

/** One line for each service. What it is made of is a tap away. */
function Visits({
  visits,
  km,
  onPick,
}: {
  visits: readonly ServiceVisit[]
  km: number
  onPick: (visit: ServiceVisit) => void
}) {
  const { t } = useTranslation()
  const words = useWords()
  const next = nextVisit(visits, km)
  const jobs = (visit: ServiceVisit) => {
    if (visitNote(visit) === 'check') return t('care.checkOnly')
    const known = visit.parts.flatMap((p) => (p.job ? [words.job(p.job)] : []))
    const others = visit.parts.flatMap((p) => (p.name === ALL_PARTS ? [] : [p.name]))
    return joinList([...new Set(known.length ? known : others)])
  }
  return (
    <Card className="py-1">
      <Rows>
        {visits.map((visit, i) => {
          const at = t('km', { km: formatKm(visit.km) })
          const age = visit.months ? t('months', { count: visit.months }) : ''
          const price = visit.sen ? formatRm(visit.sen) : t('care.free')
          const done = jobs(visit)
          return (
            <Press
              key={visit.km}
              feel="tick"
              onPress={() => onPick(visit)}
              accessibilityLabel={[i === next ? t('care.next') : '', at, age, price, done]
                .filter(Boolean)
                .join(', ')}
              className="min-h-[64px] flex-row items-center gap-3 py-2.5"
            >
              <View className="min-w-0 flex-1">
                <View className="flex-row items-center gap-2">
                  <Text variant="label">{at}</Text>
                  {i === next ? <Tag light="blue" icon={null} title={t('care.next')} /> : null}
                </View>
                {done ? (
                  <Text variant="support" tone="ink3" numberOfLines={1}>
                    {done}
                  </Text>
                ) : null}
              </View>
              <View className="items-end">
                <Text variant="label">{price}</Text>
                {age ? (
                  <Text variant="support" tone="ink3">
                    {age}
                  </Text>
                ) : null}
              </View>
            </Press>
          )
        })}
      </Rows>
    </Card>
  )
}

/** Servicing sold for some years at one price. */
function Plans({
  plans,
  onPick,
}: {
  plans: readonly ServicePlan[]
  onPick: (plan: ServicePlan) => void
}) {
  const { t } = useTranslation()
  const span = usePlanSpan()
  return (
    <Section title={t('care.plans')}>
      <Card className="py-1">
        <Rows>
          {plans.map((plan) => (
            <Row
              key={`${plan.name}${plan.sen}${plan.months}${plan.from}`}
              title={plan.name}
              titleLines={2}
              detail={plan.services ? t('care.planServices', { count: plan.services }) : span(plan)}
              detailLines={1}
              end={<Text variant="label">{formatRmShort(plan.sen)}</Text>}
              chevron
              onPress={() => onPick(plan)}
            />
          ))}
        </Rows>
      </Card>
    </Section>
  )
}
