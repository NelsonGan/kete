import {
  driveMinutes,
  type NearbyResult,
  type PoiKind,
  poiKindsFor,
  rankNearby,
} from '@kete/shared'
import type { CameraRef } from '@maplibre/maplibre-react-native'
import { useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { type ComponentRef, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, TextInput, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCurrentVehicle, useNearby, usePlaceSearch } from '@/data'
import { sayDistance } from '@/features/map/distance'
import { rememberPlace } from '@/features/map/open-place'
import { KL, type Pin, PlaceMap } from '@/features/map/PlaceMap'
import { openLocationSettings, useLocation } from '@/lib/location'
import { useOnline } from '@/lib/online'
import { fonts, useTheme } from '@/theme'
import {
  Brand,
  Button,
  Card,
  Chip,
  ChipScroll,
  Divider,
  Empty,
  hasLogo,
  Icon,
  type IconName,
  Loader,
  Notice,
  Plug,
  Press,
  RoundButton,
  Row,
  Tag,
  Text,
} from '@/ui'

const KINDS: Record<PoiKind, IconName> = {
  fuel: 'gas-pump-fill',
  charge: 'lightning-fill',
  wash: 'drop-fill',
  workshop: 'wrench-fill',
  tyres: 'tire-fill',
}
type Filter = 'mySide' | 'open24' | 'surau' | 'toilet' | 'air' | 'fast'
const FILTERS: Record<PoiKind, readonly Filter[]> = {
  fuel: ['mySide', 'open24', 'surau', 'toilet', 'air'],
  charge: ['fast', 'open24'],
  wash: ['mySide', 'open24'],
  workshop: ['mySide'],
  tyres: ['mySide'],
}
const passes = (place: NearbyResult, filter: Filter): boolean =>
  filter === 'mySide'
    ? place.side !== 'across' && place.side !== 'behind'
    : filter === 'fast'
      ? Boolean(place.tags.dc)
      : place.tags[filter] === true

export default function Nearby() {
  const { t } = useTranslation()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const { color, scheme } = useTheme()
  const online = useOnline()
  const [vehicle] = useCurrentVehicle()
  const ev = vehicle?.power === 'ev'
  const kinds = poiKindsFor(vehicle?.power ?? null)
  const first = kinds[0] as PoiKind
  const { state, ask, position } = useLocation({ watch: true })
  const [kind, setKind] = useState<PoiKind>(first)
  const [filters, setFilters] = useState<ReadonlySet<Filter>>(new Set())
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  // The tab stays open behind the others, so another vehicle has to start it afresh.
  const car = `${vehicle?.id}:${first}`
  const [shownFor, setShownFor] = useState(car)
  if (shownFor !== car) {
    setShownFor(car)
    setKind(first)
    setFilters(new Set())
    setPicked(null)
    setQuery('')
  }
  const camera = useRef<CameraRef>(null)

  const near = useNearby(kind, position)
  // Indoors a phone may never find itself, and a wait with no end says nothing.
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    if (position) return
    const timer = setTimeout(() => setWaited(true), 10_000)
    return () => clearTimeout(timer)
  }, [position])
  const typed = query.trim()
  const found = usePlaceSearch(typed, null)
  const looking = typed.length >= 2
  const from = position ?? KL
  const places = useMemo(() => {
    const list = looking ? (found.data?.places ?? []) : (near.data?.places ?? [])
    const ranked = rankNearby(list, from, looking ? null : (position?.heading ?? null))
    return ranked.filter((p) => looking || [...filters].every((f) => passes(p, f))).slice(0, 40)
  }, [looking, found.data, near.data, from, position?.heading, filters])
  const chosen = places.find((p) => p.id === picked) ?? places[0] ?? null

  // Tapping a pin brings its row to the top of the list. Measured once the new row has its
  // full size and the one before has gone back to its own.
  const list = useRef<ComponentRef<typeof ScrollView>>(null)
  const rows = useRef<ComponentRef<typeof View>>(null)
  const row = useRef<ComponentRef<typeof View>>(null)
  useLayoutEffect(() => {
    if (picked && row.current && rows.current)
      row.current.measureLayout(rows.current, (_x, y) =>
        list.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }),
      )
  }, [picked])

  // Another list starts at its top, with nothing picked in it.
  const restart = () => {
    setPicked(null)
    list.current?.scrollTo({ y: 0, animated: false })
  }
  const search = (text: string) => {
    setQuery(text)
    restart()
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: another vehicle is another list
  useLayoutEffect(() => list.current?.scrollTo({ y: 0, animated: false }), [car])

  const panel = Math.round(window.height * 0.5)
  const go = (place: NearbyResult) => {
    rememberPlace(place)
    router.push({ pathname: '/place/[id]', params: { id: place.id } })
  }
  const show = (place: NearbyResult) => {
    setPicked(place.id)
    camera.current?.easeTo({ center: [place.lon, place.lat], duration: 350 })
  }
  const asking = !position && !searching && state !== 'unknown' && state !== 'allowed'
  // Off for Kete or off for the whole phone: either way the answer is in Settings.
  const closed = state === 'refused' || state === 'off'

  const pins: Pin[] = asking
    ? []
    : // The chosen one last, so it is drawn over its neighbours.
      [...places.slice(0, 25).filter((p) => p.id !== chosen?.id), ...(chosen ? [chosen] : [])].map(
        (place) => {
          const on = place.id === chosen?.id
          return {
            id: place.id,
            lat: place.lat,
            lon: place.lon,
            on,
            onPress: () => (on ? go(place) : show(place)),
            children: on ? (
              <View
                className="h-[46px] flex-row items-center gap-2 rounded-full pr-4 pl-1.5"
                style={{ backgroundColor: '#15181D' }}
              >
                <Mark place={place} size={33} />
                <Text variant="small" color="#FFFFFF">
                  {sayDistance(place.metres)}
                </Text>
              </View>
            ) : (
              <View className="rounded-full" style={{ borderWidth: 3, borderColor: '#FFFFFF' }}>
                <Mark place={place} size={33} />
              </View>
            ),
          }
        },
      )

  return (
    <View className="flex-1 bg-canvas">
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          height: window.height - panel + 34,
        }}
      >
        <PlaceMap
          key={position ? 'here' : 'kl'}
          centre={from}
          me={position}
          pins={pins}
          camera={camera}
          // Below the search box and the chips, or the middle of the map is under them.
          top={insets.top + 122}
          zoom={position ? 14 : 10}
        />
      </View>
      <View pointerEvents="box-none" style={{ paddingTop: insets.top + 6 }}>
        <View
          className="mx-4 h-14 flex-row items-center gap-3 rounded-full px-5"
          style={{
            backgroundColor: color.card,
            shadowColor: '#15181D',
            shadowOpacity: 0.12,
            shadowRadius: 14,
            shadowOffset: { width: 0, height: 5 },
            elevation: 5,
          }}
        >
          <Icon name="magnifying-glass-bold" size={21} />
          <TextInput
            value={query}
            onChangeText={search}
            onFocus={() => setSearching(true)}
            placeholder={t(ev ? 'nearby.searchEv' : 'nearby.searchFuel')}
            accessibilityLabel={t(ev ? 'nearby.searchEv' : 'nearby.searchFuel')}
            placeholderTextColor={color.ink3}
            selectionColor={color.ink}
            cursorColor={color.ink}
            keyboardAppearance={scheme}
            autoCorrect={false}
            returnKeyType="search"
            maxFontSizeMultiplier={1.2}
            style={{
              flex: 1,
              padding: 0,
              fontFamily: fonts.text,
              fontSize: 16.5,
              color: color.ink,
            }}
          />
          {query ? (
            <Press onPress={() => search('')} accessibilityLabel={t('close')} hitSlop={10}>
              <Icon name="x-bold" size={18} tone="ink3" />
            </Press>
          ) : null}
        </View>
        {looking || asking ? null : (
          <View className="pt-3 pl-5">
            <ChipScroll key={car}>
              {kinds.map((k) => (
                <Chip
                  key={k}
                  title={t(`nearby.${k}`)}
                  icon={KINDS[k]}
                  on={k === kind}
                  onPress={() => {
                    setKind(k)
                    setFilters(new Set())
                    restart()
                  }}
                />
              ))}
            </ChipScroll>
          </View>
        )}
      </View>
      <View className="flex-1" pointerEvents="none" />
      {position && !asking ? (
        <View className="items-end px-4 pb-3">
          <RoundButton
            icon="crosshair-simple-bold"
            label={t('nearby.centre')}
            onPress={() =>
              camera.current?.easeTo({
                center: [position.lon, position.lat],
                zoom: 14,
                duration: 350,
              })
            }
          />
        </View>
      ) : null}
      {asking ? (
        <View
          className="gap-3 rounded-t-sheet bg-canvas px-gutter pt-8"
          style={{ paddingBottom: 112 + insets.bottom }}
        >
          <View className="h-[62px] w-[62px] items-center justify-center rounded-[20px] bg-yellow">
            <Icon
              name={ev ? 'plug-charging-fill' : 'road-horizon-fill'}
              size={32}
              color="#15181D"
            />
          </View>
          <Text variant="heading" accessibilityRole="header" style={{ paddingTop: 6 }}>
            {t(
              state === 'off'
                ? 'nearby.off'
                : state === 'refused'
                  ? 'nearby.refused'
                  : ev
                    ? 'nearby.askEvTitle'
                    : 'nearby.askTitle',
            )}
          </Text>
          <Text tone="ink2" style={{ paddingBottom: 8 }}>
            {t(closed ? 'nearby.refusedDetail' : 'nearby.askDetail')}
          </Text>
          <Button
            title={t(closed ? 'scan.openSettings' : 'nearby.use')}
            onPress={() => void (closed ? openLocationSettings(state) : ask())}
          />
          <Button look="quiet" title={t('nearby.byArea')} onPress={() => setSearching(true)} />
        </View>
      ) : (
        <View className="overflow-hidden rounded-t-sheet bg-canvas" style={{ height: panel }}>
          <ScrollView
            ref={list}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            <View
              ref={rows}
              collapsable={false}
              style={{
                paddingHorizontal: 20,
                paddingTop: 18,
                gap: 12,
                paddingBottom: 118 + insets.bottom,
              }}
            >
              {looking ? (
                <Text variant="label">{t('nearby.results')}</Text>
              ) : (
                <ChipScroll>
                  {FILTERS[kind].map((f) => (
                    <Chip
                      key={f}
                      title={t(`nearby.${f}`)}
                      on={filters.has(f)}
                      onPress={() => {
                        restart()
                        setFilters((before) => {
                          const next = new Set(before)
                          if (!next.delete(f)) next.add(f)
                          return next
                        })
                      }}
                    />
                  ))}
                </ChipScroll>
              )}
              {!online ? (
                <Notice icon="cloud-slash-fill" title={t('offline')} detail={t('nearby.offline')} />
              ) : null}
              {places.length === 0 ? (
                (
                  looking
                    ? found.isFetching
                    : near.isFetching || (!position && !searching && !waited)
                ) ? (
                  <View className="py-10">
                    <Loader label={t('loading')} />
                  </View>
                ) : (
                  <Empty
                    icon={KINDS[kind]}
                    title={t(position || looking ? 'nearby.none' : 'nearby.lost')}
                    detail={t('nearby.noneDetail')}
                  />
                )
              ) : (
                places.map((place, i) =>
                  place.id === chosen?.id ? (
                    <View key={place.id} ref={row} collapsable={false}>
                      <Card className="py-1.5" onPress={() => go(place)} label={place.name}>
                        <PlaceRow place={place} big />
                      </Card>
                    </View>
                  ) : (
                    <View key={place.id} className="px-4">
                      {i > 0 && places[i - 1]?.id !== chosen?.id ? <Divider /> : null}
                      <Press onPress={() => go(place)} accessibilityLabel={place.name}>
                        <PlaceRow place={place} />
                      </Press>
                    </View>
                  ),
                )
              )}
            </View>
          </ScrollView>
        </View>
      )}
    </View>
  )
}

function Mark({ place, size }: { place: NearbyResult; size: number }) {
  return place.kind === 'charge' && !hasLogo(place.brand) ? (
    <Plug place={place.tags.dc ? 'dc' : 'ac'} size={size} />
  ) : (
    <Brand brand={place.brand} name={place.name} size={size} icon={KINDS[place.kind]} />
  )
}

function PlaceRow({ place, big }: { place: NearbyResult; big?: boolean }) {
  const { t } = useTranslation()
  const minutes = driveMinutes(place.metres, place.side)
  const across = place.side === 'across' || place.side === 'behind'
  const plugs = [
    place.tags.dc ? t('station.fast', { count: place.tags.dc }) : null,
    place.tags.ac ? t('station.slow', { count: place.tags.ac }) : null,
  ].filter(Boolean)
  const size = big ? 52 : 42
  return (
    <Row
      start={<Mark place={place} size={size} />}
      title={place.name}
      detail={
        big && place.side === 'ahead' ? (
          <View className="flex-row items-center gap-2 pt-1">
            <Tag light="green" icon="arrow-up-bold" title={t('nearby.onSide')} />
            <Text variant="support" tone="ink2">
              {sayDistance(place.metres)}
            </Text>
          </View>
        ) : (
          [
            t(across ? 'nearby.uturn' : 'nearby.away', { distance: sayDistance(place.metres) }),
            ...plugs,
          ].join(', ')
        )
      }
      end={
        <Text variant="support" tone="ink2">
          {t('nearby.min', { count: minutes })}
        </Text>
      }
    />
  )
}
