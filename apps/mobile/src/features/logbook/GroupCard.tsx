import {
  type CostGroup,
  costWord,
  type FillUse,
  formatRm,
  formatSen,
  type Vehicle,
  type yearOf,
} from '@kete/shared'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { monthLetter, monthName } from '@/lib/dates'
import { groupRole } from '@/theme'
import { Card, DashLine, DayBars, Icon, Money, Notice, Num, Text } from '@/ui'

type Year = ReturnType<typeof yearOf>

/** How many fills the line shows. More than this and the dashes run together. */
const RECENT = 12

/** What the chosen kind of entry adds up to, over the entries themselves. */
export function GroupCard({
  group,
  vehicle,
  use,
  year,
}: {
  group: CostGroup
  vehicle: Vehicle
  use: FillUse
  year: Year
}) {
  if (group === 'fuel') return <FuelCard vehicle={vehicle} use={use} sen={year.sen} />
  return year.count ? <SpentCard group={group} vehicle={vehicle} year={year} /> : null
}

function FuelCard({ vehicle, use, sen }: { vehicle: Vehicle; use: FillUse; sen: number }) {
  const { t } = useTranslation()
  const router = useRouter()
  const { average, estimated, figures, senPerKm, unit } = use
  const ev = vehicle.power === 'ev'
  const spent = sen > 0 ? t('logbook.year', { amount: formatRm(sen) }) : null
  if (average === null) {
    return (
      <Notice icon="gauge-fill" title={t(ev ? 'use.needMoreEv' : 'use.needMore')} detail={spent} />
    )
  }
  const value = average.toFixed(1)
  const cost = (sign: string) =>
    senPerKm === null ? null : t('receipt.senKm', { sen: `${sign}${formatSen(senPerKm)}` })
  const each = cost(estimated ? '~' : '')
  // The line is drawn against the average, so it shows only what that is made of.
  const recent = figures.filter((f) => f.estimated === estimated).slice(-RECENT)
  return (
    <Card
      className="gap-3"
      onPress={() => router.push({ pathname: '/use', params: { vehicle: vehicle.id } })}
      label={[
        [t('logbook.average'), estimated && t('about'), value, unit].filter(Boolean).join(' '),
        cost(estimated ? `${t('about')} ` : ''),
        spent,
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <View>
        <View className="flex-row items-center justify-between">
          <Text tone="ink2">{t('logbook.average')}</Text>
          <Icon name="caret-right-bold" size={18} tone="ink3" />
        </View>
        <Num variant="number" before={estimated ? '~' : undefined} value={value} unit={unit} />
      </View>
      {recent.length >= 3 ? (
        <DashLine
          average={average}
          points={recent.map((f) => ({ key: f.entryId, value: f.value, best: f.best }))}
        />
      ) : null}
      <View className="flex-row flex-wrap justify-between gap-x-3">
        {each ? <Text variant="small">{each}</Text> : null}
        {spent ? (
          <Text variant="support" tone="ink2">
            {spent}
          </Text>
        ) : null}
      </View>
    </Card>
  )
}

function SpentCard({ group, vehicle, year }: { group: CostGroup; vehicle: Vehicle; year: Year }) {
  const { t } = useTranslation()
  return (
    <Card className="gap-3">
      <View>
        <View className="flex-row items-center justify-between">
          <Text tone="ink2">{t('logbook.yearTitle')}</Text>
          <Text variant="support" tone="ink2">
            {t(`month.count.${costWord(group, vehicle)}`, { count: year.count })}
          </Text>
        </View>
        <Money sen={year.sen} variant="number" />
      </View>
      <DayBars
        height={60}
        days={year.months.map((m) => ({
          key: m.month,
          value: m.sen,
          role: groupRole[group],
          spoken: `${monthName(m.month)}, ${formatRm(m.sen)}`,
        }))}
        labels={year.months.map((m, at) => ({ at, text: monthLetter(m.month) }))}
      />
    </Card>
  )
}
