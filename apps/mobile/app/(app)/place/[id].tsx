import { distanceKm, type EntryKind, formatRmShort, type Poi, yearRange } from '@kete/shared'
import * as Linking from 'expo-linking'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Platform, ScrollView, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTable } from '@/data'
import { FORM, leaveDraft } from '@/features/log/draft'
import { sayDistance } from '@/features/map/distance'
import { placeSeen } from '@/features/map/open-place'
import { PlaceMap } from '@/features/map/PlaceMap'
import { track } from '@/lib/analytics'
import { monthName, today } from '@/lib/dates'
import { useLocation } from '@/lib/location'
import { useTheme } from '@/theme'
import {
  Brand,
  Button,
  ButtonRow,
  Card,
  Empty,
  Icon,
  type IconName,
  RoundButton,
  Screen,
  Tag,
  Text,
  Ticks,
  TopBar,
  useLeave,
} from '@/ui'

const HERE: Record<
  Poi['kind'],
  { kind: EntryKind; words: 'logFuel' | 'logCharge' | 'logWash' | 'logCare'; icon: IconName }
> = {
  fuel: { kind: 'fuel', words: 'logFuel', icon: 'gas-pump-fill' },
  charge: { kind: 'charge', words: 'logCharge', icon: 'lightning-fill' },
  wash: { kind: 'wash', words: 'logWash', icon: 'drop-fill' },
  workshop: { kind: 'care', words: 'logCare', icon: 'wrench-fill' },
  tyres: { kind: 'care', words: 'logCare', icon: 'tire-fill' },
}
const TAGS = [
  ['surau', 'mosque-fill'],
  ['toilet', 'toilet-fill'],
  ['air', 'wind-fill'],
  ['shop', 'storefront-fill'],
  ['atm', 'bank-fill'],
  ['cafe', 'coffee-fill'],
  ['ev', 'lightning-fill'],
  ['wash', 'drop-fill'],
] as const

export default function PlaceRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const place = placeSeen(id)
  const { t } = useTranslation()
  const kind = place?.kind
  useEffect(() => {
    if (kind) track('Place Opened', { kind })
  }, [kind])
  if (place) return <Station place={place} />
  return (
    <Screen bar={<TopBar />}>
      <Empty icon="map-pin-fill" title={t('nearby.none')} detail={t('nearby.noneDetail')} />
    </Screen>
  )
}

function Station({ place }: { place: Poi }) {
  const { t } = useTranslation()
  const router = useRouter()
  const leave = useLeave()
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const { color, scheme } = useTheme()
  const { position } = useLocation()
  const entries = Object.values(useTable('entry'))
  const here = HERE[place.kind]
  const year = +today().slice(0, 4)
  const [from] = yearRange(year)
  const same = entries.filter((e) => e.kind === here.kind && e.at >= from)
  const visits = same.filter(
    (e) => e.place_id === place.id || (e.place_id === null && e.place_name === place.name),
  )
  const spent = visits.reduce((sum, e) => sum + e.amount_sen, 0)
  const map = Math.round(window.height * 0.32)
  const metres = position ? Math.round(distanceKm(position, place) * 1000) : null
  const known = TAGS.some(([tag]) => place.tags[tag] !== undefined)

  const label = encodeURIComponent(place.name)
  const at = `${place.lat},${place.lon}`
  const open = (app: 'waze' | 'google' | 'apple') =>
    void Linking.openURL(
      app === 'waze'
        ? `https://waze.com/ul?ll=${at}&navigate=yes`
        : app === 'google'
          ? `https://www.google.com/maps/dir/?api=1&destination=${at}`
          : `https://maps.apple.com/?daddr=${at}&q=${label}`,
    )
  const log = () => {
    leaveDraft({
      kind: here.kind,
      place: { id: place.id, name: place.name, brand: place.brand, lat: place.lat, lon: place.lon },
      ...(place.kind === 'charge' ? { charge_place: place.tags.dc ? 'dc' : 'ac' } : {}),
    })
    router.push(FORM[here.kind] as '/log/fuel')
  }
  return (
    <View className="flex-1 bg-canvas">
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <View style={{ height: map }}>
        <PlaceMap
          still
          centre={place}
          me={metres !== null && metres < 4_000 ? position : null}
          zoom={15}
          pins={[
            {
              id: place.id,
              lat: place.lat,
              lon: place.lon,
              on: true,
              children: (
                <View
                  className="h-[46px] flex-row items-center gap-2 rounded-full pr-4 pl-1.5"
                  style={{ backgroundColor: '#15181D' }}
                >
                  <Brand brand={place.brand} name={place.name} size={34} icon={here.icon} />
                  <Text variant="small" color="#FFFFFF">
                    {metres === null ? place.name : sayDistance(metres)}
                  </Text>
                </View>
              ),
            },
          ]}
        />
        <View style={{ position: 'absolute', left: 18, top: insets.top + 6 }}>
          <RoundButton icon="arrow-left-bold" label={t('back')} onPress={leave} />
        </View>
      </View>
      <ScrollView
        className="rounded-t-sheet bg-canvas"
        style={{ marginTop: -34 }}
        contentContainerStyle={{
          padding: 20,
          paddingTop: 24,
          gap: 12,
          paddingBottom: insets.bottom + 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View className="gap-1">
          <Text variant="heading" accessibilityRole="header">
            {place.name}
          </Text>
          {place.street || place.city ? (
            <Text variant="support" tone="ink2">
              {[place.street, place.city].filter(Boolean).join(', ')}
            </Text>
          ) : null}
        </View>
        <View className="flex-row flex-wrap gap-2">
          {place.tags.open24 ? (
            <Tag light="green" icon="clock-fill" title={t('station.open24')} />
          ) : null}
          {place.tags.dc ? (
            <Tag
              light="amber"
              icon="lightning-fill"
              title={t('station.fast', { count: place.tags.dc })}
            />
          ) : null}
          {place.tags.ac ? (
            <Tag
              light="blue"
              icon="plug-charging-fill"
              title={t('station.slow', { count: place.tags.ac })}
            />
          ) : null}
          {place.tags.sockets?.map((s) => (
            <Tag key={s} light="blue" icon={null} title={s} />
          ))}
        </View>
        {place.kind === 'fuel' ? (
          <Card className="px-2 py-4">
            {known ? (
              <View className="flex-row flex-wrap gap-y-4">
                {TAGS.map(([tag, icon]) => {
                  const there = place.tags[tag] === true
                  return (
                    <View
                      key={tag}
                      className="items-center gap-1.5"
                      style={{ width: '25%' }}
                      accessible
                      accessibilityLabel={there ? t(`nearby.${tag}`) : undefined}
                    >
                      <Icon name={icon} size={27} tone={there ? 'ink' : 'ink4'} />
                      <Text variant="small" tone={there ? 'ink' : 'ink4'} numberOfLines={1}>
                        {t(`nearby.${tag}`)}
                      </Text>
                    </View>
                  )
                })}
              </View>
            ) : (
              <Text variant="support" tone="ink2" center>
                {t('station.unknown')}
              </Text>
            )}
          </Card>
        ) : null}
        {visits.length ? (
          <Card className="gap-1">
            <Text variant="label">{t('station.here', { count: visits.length })}</Text>
            {spent > 0 ? (
              <Text variant="support" tone="ink2">
                {t('station.spent', {
                  amount: formatRmShort(spent),
                  month: monthName(`${year}-01`),
                })}
              </Text>
            ) : null}
            <View className="py-2">
              <Ticks
                total={Math.max(10, Math.min(60, same.length))}
                height={24}
                runs={[
                  {
                    count: Math.max(
                      1,
                      Math.round(
                        (visits.length / same.length) * Math.max(10, Math.min(60, same.length)),
                      ),
                    ),
                    color: color.fuel,
                  },
                ]}
              />
            </View>
            <Text variant="caption" tone="ink2">
              {t('station.share', { count: visits.length, total: same.length, year })}
            </Text>
          </Card>
        ) : null}
        <ButtonRow>
          <View className="flex-1">
            <Button look="quiet" size="md" title="Waze" onPress={() => open('waze')} />
          </View>
          <View className="flex-1">
            <Button look="quiet" size="md" title="Google Maps" onPress={() => open('google')} />
          </View>
          {Platform.OS === 'ios' ? (
            <View className="flex-1">
              <Button look="quiet" size="md" title="Maps" onPress={() => open('apple')} />
            </View>
          ) : null}
        </ButtonRow>
        <Button look="yellow" icon={here.icon} title={t(`station.${here.words}`)} onPress={log} />
        {place.tags.phone ? (
          <Button
            look="quiet"
            size="md"
            icon="phone-fill"
            title={t('station.call')}
            onPress={() => void Linking.openURL(`tel:${place.tags.phone?.replace(/[^\d+]/g, '')}`)}
          />
        ) : null}
        <Text variant="caption" tone="ink3" center>
          {t('station.source')}
        </Text>
      </ScrollView>
    </View>
  )
}
