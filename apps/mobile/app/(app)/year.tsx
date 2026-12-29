import type { Face } from '@kete/shared'
import {
  dateOf,
  distanceBetween,
  formatKm,
  formatLitres,
  type Vehicle,
  yearRange,
  yearReview,
} from '@kete/shared'
import { type ReactNode, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import { useEntries, useSummary } from '@/data'
import { useThisVehicle } from '@/features/useThisVehicle'
import { longDate, today } from '@/lib/dates'
import { shareView, type ViewRef } from '@/lib/share'
import { facePalette } from '@/theme'
import {
  Dial,
  Digits,
  Empty,
  FacePanel,
  Logo,
  Num,
  Press,
  RoundButton,
  Say,
  Screen,
  Text,
  Ticks,
  TopBar,
  VehicleArt,
} from '@/ui'

export default function YearRoute() {
  const vehicle = useThisVehicle()
  return vehicle ? <Year vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

const KL_TO_PENANG = 350

function Year({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const window = useWindowDimensions()
  const entries = useEntries(vehicle.id)
  const { tanks, readings } = useSummary(vehicle)
  const year = +today().slice(0, 4)
  const review = useMemo(() => {
    const [from, to] = yearRange(year)
    return yearReview(
      year,
      entries,
      tanks,
      distanceBetween(vehicle, readings, from, Math.min(to, Date.now())),
    )
  }, [year, entries, tanks, vehicle, readings])
  const width = Math.min(window.width - 64, 360)
  const months = Math.max(1, +today().slice(5, 7))
  const times = Math.floor(review.km / KL_TO_PENANG)
  const foams = vehicle.kind === 'car'
  const cards: ReactNode[] = []
  if (review.km >= 100) {
    cards.push(
      <Poster key="km" face={vehicle.face} width={width} year={year}>
        <Num
          variant="hero"
          value={formatKm(review.km)}
          style={{ fontSize: 70, lineHeight: 80, marginVertical: -6 }}
        />
        <Text variant="heading">{times >= 2 ? t('year.km', { times }) : t('year.kmShort')}</Text>
        <View className="flex-1 items-center justify-end">
          <Dial needle={false} value={1} width={width * 1.1} animate={false}>
            <VehicleArt vehicle={vehicle} width={width * 0.92} />
          </Dial>
        </View>
      </Poster>,
    )
  }
  if (review.fills > 0) {
    cards.push(
      <Poster key="fuel" face="malam" width={width} year={year}>
        <Text variant="heading">{t('year.pump', { count: review.fills })}</Text>
        <View className="flex-1 items-end justify-center gap-2">
          <Text variant="small" tone="ink2">
            {t('log.rm')}
          </Text>
          <Digits text={(review.fuelSen / 100).toFixed(2)} height={66} minLength={6} />
          <Text variant="small" tone="ink2" style={{ paddingTop: 10 }}>
            {t('log.litre')}
          </Text>
          <Digits
            text={formatLitres(review.litresMl, 2).replace(/,/g, '')}
            height={66}
            minLength={6}
          />
        </View>
        <Say variant="fact">
          {t('year.month', { litres: Math.round(review.litresMl / 1000 / months) })}
        </Say>
      </Poster>,
    )
  }
  if (review.washes > 0) {
    cards.push(
      <Poster key="wash" face="laut" width={width} year={year}>
        <Num variant="hero" value={String(review.washes)} />
        <Text variant="heading">{t('year.washes')}</Text>
        <View className="flex-1 items-center justify-end">
          <VehicleArt vehicle={vehicle} foam={foams} width={width * 0.92} />
        </View>
      </Poster>,
    )
  }
  if (review.best) {
    const { best } = review
    const place = entries.find((e) => e.id === best.entryId)?.place_name
    cards.push(
      <Poster key="best" face="jalan" width={width} year={year}>
        <View
          className="gap-1 rounded-[22px] p-4"
          style={{ borderWidth: 3, borderColor: '#FFFFFF' }}
        >
          <Text variant="small">{t('year.bestRun')}</Text>
          <Text variant="heading" numberOfLines={2}>
            {place ?? `${formatKm(best.km)} km`}
          </Text>
          <Text variant="support">{longDate(dateOf(best.at)).replace(/ \d{4}$/, '')}</Text>
        </View>
        <View className="flex-1 justify-center">
          <Num variant="hero" value={best.kmPerL.toFixed(1)} />
          <Text variant="heading">{t('year.kmPerL')}</Text>
        </View>
        <Ticks total={56} height={60} width={width - 52} runs={[{ count: 56, color: '#FFFFFF' }]} />
        <View className="h-4" />
      </Poster>,
    )
  }
  return (
    <Screen bar={<TopBar title={t('year.title', { year })} />} className="px-0">
      {cards.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={width + 14}
          decelerationRate="fast"
          contentContainerStyle={{
            paddingHorizontal: 20,
            gap: 14,
            paddingVertical: 8,
            ...(cards.length === 1 ? { flexGrow: 1, justifyContent: 'center' } : {}),
          }}
        >
          {cards}
        </ScrollView>
      ) : (
        <Empty icon="star-fill" title={t('year.title', { year })} detail={t('year.empty')} />
      )}
    </Screen>
  )
}

function Poster({
  face,
  width,
  year,
  children,
}: {
  face: Face
  width: number
  year: number
  children: ReactNode
}) {
  const { t } = useTranslation()
  const ref = useRef<ViewRef>(null)
  // Always by day: a card is for sending to other people, whatever the hour here.
  const palette = facePalette(face, 'light')
  const share = () => void shareView(ref, t('year.share'))
  return (
    <View className="gap-3">
      <Press onPress={share} accessibilityLabel={t('year.share')}>
        <View ref={ref} collapsable={false}>
          <FacePanel
            face={palette}
            className="gap-2 overflow-hidden rounded-panel p-[26px]"
            style={{ width, height: width * 1.76 }}
          >
            <View className="flex-1 gap-2">{children}</View>
            <View className="flex-row items-end justify-between pt-3">
              <Logo height={25} />
              <Text variant="small">{String(year)}</Text>
            </View>
          </FacePanel>
        </View>
      </Press>
      <View className="items-center">
        <RoundButton icon="export-bold" label={t('year.share')} onPress={share} size={52} />
      </View>
    </View>
  )
}
