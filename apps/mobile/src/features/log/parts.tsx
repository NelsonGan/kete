import {
  addDays,
  checkOdometer,
  dateOf,
  type Entry,
  type EntryKind,
  formatKm,
  formatKwh,
  formatLitres,
  formatRm,
  MAX_ENERGY_WH,
  MAX_KM,
  MAX_LITRES_ML,
  MAX_SEN,
  type OdoSource,
  type Poi,
  type PoiKind,
  type Reading,
  rankNearby,
  startOfDate,
  type Vehicle,
} from '@kete/shared'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { keepMedia, useEntries, useMediaUri, useNearby, usePlaceSearch, useVehicles } from '@/data'
import { sayDistance } from '@/features/map/distance'
import { sayClock, sayDate, today } from '@/lib/dates'
import { reportError } from '@/lib/errors'
import { openLocationSettings, useLocation } from '@/lib/location'
import { joinPhrases } from '@/lib/phrases'
import {
  Brand,
  Button,
  Card,
  Chip,
  ChipWrap,
  DatePicker,
  Divider,
  Empty,
  Field,
  Icon,
  type IconName,
  type Key,
  Keypad,
  Notice,
  Num,
  Plate,
  Press,
  press,
  Reorder,
  Row,
  Rows,
  Sheet,
  Text,
  useToast,
  VehicleArt,
} from '@/ui'

/**
 * The rows every log form shares. All of them are optional, all of them start
 * filled in with the best guess, and a guess always says it is one.
 */

export const Dot = ({ icon }: { icon: IconName }) => (
  <View className="h-10 w-10 items-center justify-center rounded-full bg-inset">
    <Icon name={icon} size={21} />
  </View>
)

// --- What to correct -----------------------------------------------------------

/** Beside the figure an entry cannot be saved with, naming it and the most it can be. */
export function Refused({
  field,
  typed = null,
}: {
  /** What `useLogForm().refused` answered. */
  field: string | null
  /** The figure the driver typed, when the one refused was worked out from it. */
  typed?: 'amount' | null
}) {
  const { t } = useTranslation()
  if (!field) return null
  const [what, most] =
    field === 'amount_sen'
      ? (['amount', formatRm(MAX_SEN)] as const)
      : field === 'detail.litres_ml'
        ? (['litres', `${formatLitres(MAX_LITRES_ML)} L`] as const)
        : field === 'detail.energy_wh'
          ? (['energy', `${formatKwh(MAX_ENERGY_WH)} kWh`] as const)
          : field === 'odo_km' || field === 'start_km'
            ? (['odometer', t('km', { km: formatKm(MAX_KM) })] as const)
            : field.startsWith('place_')
              ? (['place', null] as const)
              : (['other', null] as const)
  return (
    <Notice
      look="warn"
      icon="warning-fill"
      title={t(`log.correct.${what === 'litres' || what === 'energy' ? (typed ?? what) : what}`)}
      detail={most ? t('log.atMost', { most }) : null}
    />
  )
}

// --- Which vehicle ------------------------------------------------------------

/** The plate in the bar. Pressing it logs for another vehicle instead. */
export function VehiclePicker({
  vehicle,
  onChange,
  only,
}: {
  vehicle: Vehicle
  onChange: (vehicle: Vehicle) => void
  only?: (vehicle: Vehicle) => boolean
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const vehicles = useVehicles().filter((v) => (only ? only(v) : true))
  // The one showing may not be one of them, and then a single other is still a choice.
  const many = vehicles.some((v) => v.id !== vehicle.id)
  return (
    <>
      <Press
        disabled={!many}
        onPress={() => setOpen(true)}
        accessibilityLabel={`${vehicle.plate}, ${t('vehicle.switch')}`}
        className="flex-row items-center gap-2"
      >
        <Plate plate={vehicle.plate} ev={vehicle.ev_plate} align="center" />
        {many ? <Icon name="caret-down-bold" size={15} /> : null}
      </Press>
      <VehicleSheet
        open={open}
        onClose={() => setOpen(false)}
        vehicles={vehicles}
        current={vehicle.id}
        onPick={onChange}
      />
    </>
  )
}

/** The vehicles to choose from. With `onOrder`, each has a handle to put it somewhere else. */
export function VehicleSheet({
  open,
  onClose,
  vehicles,
  current,
  onPick,
  onOrder,
}: {
  open: boolean
  onClose: () => void
  vehicles: Vehicle[]
  current: string | null
  onPick: (vehicle: Vehicle) => void
  onOrder?: (ids: string[]) => void
}) {
  const { t } = useTranslation()
  const rows = vehicles.map((v) => ({
    id: v.id,
    art: (
      <View className="w-[76px] items-center">
        <VehicleArt vehicle={v} width={74} shadow={false} />
      </View>
    ),
    plate: <Plate plate={v.plate} ev={v.ev_plate} size="sm" />,
    plateText: v.plate,
    name: v.name ?? [v.make, v.model].filter(Boolean).join(' '),
    check: v.id === current ? <Icon name="check-circle-fill" size={24} /> : null,
    onPress: () => {
      onPick(v)
      onClose()
    },
  }))
  return (
    <Sheet open={open} onClose={onClose} title={t('vehicle.switch')}>
      <Card className="py-1">
        {onOrder ? (
          <Reorder
            items={rows.map((r) => ({
              id: r.id,
              label: [r.plateText, r.name].filter(Boolean).join(', '),
              selected: r.check !== null,
              onPress: r.onPress,
              body: (
                <>
                  {r.art}
                  <View className="min-w-0 flex-1">
                    {r.plate}
                    {r.name ? (
                      <Text variant="support" tone="ink3" numberOfLines={1}>
                        {r.name}
                      </Text>
                    ) : null}
                  </View>
                  {r.check}
                </>
              ),
            }))}
            onOrder={onOrder}
          />
        ) : (
          <Rows>
            {rows.map((r) => (
              <Row
                key={r.id}
                start={r.art}
                title={r.plate}
                detail={r.name}
                end={r.check}
                onPress={r.onPress}
              />
            ))}
          </Rows>
        )}
      </Card>
    </Sheet>
  )
}

// --- When ---------------------------------------------------------------------

/** Rough times of day, for something remembered later. */
const PARTS = [
  { key: 'morning', hour: 9 },
  { key: 'afternoon', hour: 14 },
  { key: 'evening', hour: 19 },
] as const

export function WhenRow({ at, onChange }: { at: number; onChange: (at: number) => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const isNow = Math.abs(Date.now() - at) < 10 * 60_000
  return (
    <>
      <Row
        start={<Dot icon="clock-fill" />}
        title={isNow ? t('now') : joinPhrases(sayDate(dateOf(at)), sayClock(at))}
        detail={t('log.when')}
        chevron
        onPress={() => setOpen(true)}
      />
      <WhenSheet open={open} onClose={() => setOpen(false)} at={at} onChange={onChange} />
    </>
  )
}

function WhenSheet({
  open,
  onClose,
  at,
  onChange,
}: {
  open: boolean
  onClose: () => void
  at: number
  onChange: (at: number) => void
}) {
  const { t } = useTranslation()
  const now = today()
  const date = dateOf(at)
  const set = (day: string, ms: number) => {
    // Never in the future: a fill logged for tomorrow is a slip.
    onChange(Math.min(startOfDate(day) + ms, Date.now()))
  }
  const time = at - startOfDate(date)
  const quick = [0, 1, 2, 3].map((back) => addDays(now, -back))
  const [shortcuts, setShortcuts] = useState(0)
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('log.when')}
      footer={<Button title={t('done')} onPress={onClose} />}
    >
      <ChipWrap>
        <Chip
          title={t('now')}
          on={Math.abs(Date.now() - at) < 10 * 60_000}
          onPress={() => {
            onChange(Date.now())
            onClose()
          }}
        />
        {quick.slice(1).map((day) => (
          <Chip
            key={day}
            title={sayDate(day)}
            on={date === day}
            onPress={() => {
              set(day, time)
              setShortcuts((n) => n + 1)
            }}
          />
        ))}
      </ChipWrap>
      <Card>
        <DatePicker value={date} max={now} shortcuts={shortcuts} onPick={(day) => set(day, time)} />
      </Card>
      <ChipWrap>
        {PARTS.map((part) => (
          <Chip
            key={part.key}
            title={t(`log.${part.key}`)}
            on={Math.round(time / 3_600_000) === part.hour}
            onPress={() => set(date, part.hour * 3_600_000)}
          />
        ))}
      </ChipWrap>
    </Sheet>
  )
}

// --- Where --------------------------------------------------------------------

export interface PlaceValue {
  id: string | null
  name: string
  brand: string | null
  lat: number | null
  lon: number | null
}
export const placeOf = (entry: Entry): PlaceValue | null =>
  entry.place_name
    ? {
        id: entry.place_id,
        name: entry.place_name,
        brand: entry.place_brand,
        lat: entry.lat,
        lon: entry.lon,
      }
    : null
export const placeFields = (place: PlaceValue | null) => ({
  place_id: place?.id ?? null,
  place_name: place?.name ?? null,
  place_brand: place?.brand ?? null,
  lat: place?.lat ?? null,
  lon: place?.lon ?? null,
})
const fromPoi = (poi: Poi): PlaceValue => ({
  id: poi.id,
  name: poi.name,
  brand: poi.brand,
  lat: poi.lat,
  lon: poi.lon,
})

/** Close enough to a station to be standing in it. */
const HERE_METRES = 130

/** The place the phone is standing in, if it is standing in one. */
export function useHere(kind: PoiKind | null): PlaceValue | null {
  const { fresh } = useLocation()
  const { data } = useNearby(kind ?? 'fuel', kind ? fresh : null)
  return useMemo(() => {
    if (!fresh || !data || !kind) return null
    const nearest = rankNearby(data.places, fresh, null)[0]
    return nearest && nearest.metres <= HERE_METRES ? fromPoi(nearest) : null
  }, [fresh, data, kind])
}

/** Where this driver usually goes for this, most often first. */
export function useUsualPlaces(vehicleId: string, kinds: readonly EntryKind[]): PlaceValue[] {
  const entries = useEntries(vehicleId)
  return useMemo(() => {
    const seen = new Map<string, { place: PlaceValue; count: number }>()
    for (const entry of entries) {
      const place = kinds.includes(entry.kind) ? placeOf(entry) : null
      if (!place) continue
      const kept = seen.get(place.name)
      if (kept) kept.count += 1
      else seen.set(place.name, { place, count: 1 })
    }
    return [...seen.values()].sort((a, b) => b.count - a.count).map((s) => s.place)
  }, [entries, kinds])
}

export function PlaceRow({
  place,
  onChange,
  kind,
  usual,
  here,
}: {
  place: PlaceValue | null
  onChange: (place: PlaceValue | null) => void
  kind: PoiKind
  usual: PlaceValue[]
  here: PlaceValue | null
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const detail =
    place && here?.id === place.id
      ? t('log.hereNow')
      : place && usual[0]?.name === place.name
        ? t('log.yourUsual')
        : t('log.place')
  return (
    <>
      <Row
        start={
          place ? <Brand brand={place.brand} name={place.name} /> : <Dot icon="map-pin-fill" />
        }
        title={place?.name ?? t('log.addPlace')}
        detail={place ? detail : t('optional')}
        chevron
        onPress={() => setOpen(true)}
      />
      <PlaceSheet
        open={open}
        onClose={() => setOpen(false)}
        kind={kind}
        usual={usual}
        value={place}
        onPick={(next) => {
          onChange(next)
          setOpen(false)
        }}
      />
    </>
  )
}

function PlaceSheet({
  open,
  onClose,
  kind,
  usual,
  value,
  onPick,
}: {
  open: boolean
  onClose: () => void
  kind: PoiKind
  usual: PlaceValue[]
  value: PlaceValue | null
  onPick: (place: PlaceValue | null) => void
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const { position, state, ask } = useLocation()
  // Nothing nearby is only true once the phone has said where it is.
  const lost = !position && state !== 'allowed' && state !== 'unknown'
  const nearby = useNearby(kind, open ? position : null)
  const found = usePlaceSearch(query, kind)
  const typed = query.trim()
  const list = useMemo(() => {
    // Four stations of one brand look the same without where they are.
    if (typed.length >= 2) {
      return (found.data?.places ?? []).slice(0, 12).map((p) => ({
        place: fromPoi(p),
        detail: [p.street, p.city].filter(Boolean).join(', ') || null,
      }))
    }
    const often = usual.slice(0, 4)
    const known = new Set(often.map((p) => p.id ?? p.name))
    const near =
      position && nearby.data ? rankNearby(nearby.data.places, position, null).slice(0, 8) : []
    return [
      ...often.map((place) => ({ place, detail: t('log.yourUsual') })),
      ...near
        .filter((p) => !known.has(p.id))
        .map((p) => ({
          place: fromPoi(p),
          detail: [sayDistance(p.metres), p.street].filter(Boolean).join(', '),
        })),
    ]
  }, [typed, found.data, nearby.data, position, usual, t])
  return (
    <Sheet open={open} onClose={onClose} title={t('log.place')}>
      <Field
        label={t('log.placeSearch')}
        value={query}
        onChangeText={setQuery}
        maxLength={120}
        autoCorrect={false}
        returnKeyType="done"
        end={<Icon name="magnifying-glass-bold" size={20} tone="ink3" />}
      />
      <Card className="py-1">
        <Rows>
          {typed.length >= 2 ? (
            <Row
              start={<Dot icon="plus-bold" />}
              title={t('log.placeTyped', { name: typed })}
              onPress={() => onPick({ id: null, name: typed, brand: null, lat: null, lon: null })}
            />
          ) : null}
          {lost && typed.length < 2 ? (
            <Row
              start={<Dot icon="crosshair-simple-bold" />}
              title={t('log.placeNear')}
              detail={t(state === 'ask' ? 'nearby.use' : 'nearby.off')}
              chevron
              onPress={() => void (state === 'ask' ? ask() : openLocationSettings(state))}
            />
          ) : null}
          {list.map(({ place, detail }) => (
            <Row
              key={`${place.id ?? ''}${place.name}`}
              start={<Brand brand={place.brand} name={place.name} />}
              title={place.name}
              detail={detail}
              detailLines={1}
              end={
                value && (value.id ?? value.name) === (place.id ?? place.name) ? (
                  <Icon name="check-circle-fill" size={24} />
                ) : null
              }
              onPress={() => onPick(place)}
            />
          ))}
          {value ? (
            <Row
              start={<Dot icon="x-bold" />}
              title={t('log.clearPlace')}
              onPress={() => onPick(null)}
            />
          ) : null}
        </Rows>
        {list.length === 0 && typed.length < 2 && !value && !lost ? (
          <Empty
            icon="map-pin-fill"
            title={t(!position ? 'nearby.lost' : nearby.isFetching ? 'loading' : 'log.placeNone')}
          />
        ) : null}
      </Card>
    </Sheet>
  )
}

// --- Odometer -----------------------------------------------------------------

export interface OdometerValue {
  km: number | null
  source: OdoSource | null
}

/**
 * Starts at the best guess, so nobody has to walk back to the car. A guess is
 * saved as a guess and never used to work out fuel use.
 */
export function OdometerRow({
  value,
  onChange,
  readings,
  expected,
  at,
  since,
  onScan,
}: {
  value: OdometerValue
  onChange: (value: OdometerValue) => void
  readings: readonly Reading[]
  expected: number
  at: number
  /** What to say about the distance since last time, once it is a real reading. */
  since?: string | null
  onScan?: () => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const guessed = value.source === 'guess' || value.km === null
  return (
    <>
      <Row
        start={<Dot icon="gauge-fill" />}
        title={t('km', { km: formatKm(guessed ? expected : (value.km ?? expected)) })}
        detail={guessed ? t('log.guess') : (since ?? t('log.odometer'))}
        onPress={() => setOpen(true)}
        end={
          onScan ? (
            <Press
              onPress={onScan}
              accessibilityLabel={t('quick.scan')}
              className="h-11 w-11 items-center justify-center"
            >
              <Icon name="camera-fill" size={24} tone="ink2" />
            </Press>
          ) : null
        }
        chevron={!onScan}
      />
      <OdometerSheet
        open={open}
        onClose={() => setOpen(false)}
        value={value}
        onChange={onChange}
        readings={readings}
        expected={expected}
        at={at}
      />
    </>
  )
}

export function OdometerSheet({
  open,
  onClose,
  value,
  onChange,
  readings,
  expected,
  at,
  inPlace,
  readingOnly,
}: {
  open: boolean
  onClose: () => void
  value: OdometerValue
  onChange: (value: OdometerValue) => void
  readings: readonly Reading[]
  expected: number
  at: number
  inPlace?: boolean
  /** Only a reading is worth saving here, so the estimate cannot be taken as one. */
  readingOnly?: boolean
}) {
  const { t } = useTranslation()
  const typed = value.source && value.source !== 'guess' ? value.km : null
  const [text, setText] = useState<string | null>(null)
  // What was typed and then closed without Done was given up.
  useEffect(() => {
    if (open) setText(null)
  }, [open])
  const shown = text ?? (typed !== null ? String(typed) : '')
  const km = shown ? Number(shown) : null
  const check = km !== null && shown.length >= 2 ? checkOdometer(km, at, readings, expected) : null
  const tooFar = km !== null && km > MAX_KM
  const suggest = check?.kind === 'backwards' ? check.suggestKm : null
  const finish = (next: OdometerValue) => {
    onChange(next)
    setText(null)
    onClose()
  }
  const onKey = (key: Key) =>
    setText(press(shown, key, { decimals: 0, maxDigits: 7, fresh: text === null }))
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('log.odoTitle')}
      inPlace={inPlace}
      footer={
        // With nothing typed, the grey number is what is kept. It is left to be worked out, since
        // another date changes it.
        <Button
          title={t('done')}
          disabled={tooFar || (km === null && readingOnly)}
          onPress={() =>
            finish(km === null ? { km: null, source: 'guess' } : { km, source: 'typed' })
          }
        />
      }
    >
      <View className="items-center gap-1 py-2">
        <Num
          variant="number"
          value={km === null ? formatKm(expected) : formatKm(km)}
          unit="km"
          tone={km === null ? 'ink4' : 'ink'}
        />
        <Text variant="support" tone="ink2">
          {km === null ? t('log.guess') : t('log.odoGuess', { km: formatKm(expected) })}
        </Text>
      </View>
      {tooFar ? (
        <Refused field="odo_km" />
      ) : check?.kind === 'backwards' ? (
        <Notice
          look="warn"
          icon="warning-fill"
          title={t('log.odoBack')}
          detail={t('log.odoBackDetail', { km: formatKm(check.lastKm) })}
          end={
            suggest !== null ? (
              <Button
                size="sm"
                title={`${formatKm(suggest)}?`}
                onPress={() => setText(String(suggest))}
              />
            ) : null
          }
        />
      ) : check?.kind === 'jump' ? (
        <Notice
          look="warn"
          icon="warning-fill"
          title={t('log.odoJump', {
            km: formatKm(check.km),
            days: t('days', { count: check.days }),
          })}
        />
      ) : null}
      <Keypad onKey={onKey} decimal={false} labels={{ back: t('backspace'), point: t('point') }} />
    </Sheet>
  )
}

// --- Note and photos ----------------------------------------------------------

/** Small photos in a line, with a button to add another. */
export function PhotoRow({
  garage,
  media,
  onChange,
}: {
  garage: string
  media: string[]
  onChange: (media: string[]) => void
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const add = async (from: 'camera' | 'library') => {
    setOpen(false)
    try {
      if (from === 'camera') {
        const allowed = await ImagePicker.requestCameraPermissionsAsync()
        if (!allowed.granted) return
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 }
      const result =
        from === 'camera'
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync({
              ...options,
              allowsMultipleSelection: true,
              selectionLimit: 6,
            })
      if (result.canceled) return
      const added = await Promise.all(result.assets.map((asset) => keepMedia(asset.uri)))
      onChange([...media, ...added].slice(0, 12))
    } catch (error) {
      reportError(error, { where: 'add photo' })
      toast({ title: t('somethingWrong'), icon: 'warning-circle-fill' })
    }
  }
  return (
    <>
      <Row
        start={<Dot icon="receipt-fill" />}
        title={media.length ? t('log.photo') : t('log.addPhoto')}
        detail={
          media.length ? (
            <View className="flex-row flex-wrap gap-2 pt-1.5">
              {media.map((id) => (
                <Thumb
                  key={id}
                  garage={garage}
                  id={id}
                  onRemove={() => onChange(media.filter((m) => m !== id))}
                />
              ))}
            </View>
          ) : (
            t('log.photo')
          )
        }
        end={<Icon name="plus-bold" size={20} tone="ink3" />}
        onPress={() => setOpen(true)}
      />
      <PhotoSource open={open} onClose={() => setOpen(false)} onPick={add} />
    </>
  )
}

function PhotoSource({
  open,
  onClose,
  onPick,
}: {
  open: boolean
  onClose: () => void
  onPick: (from: 'camera' | 'library') => void
}) {
  const { t } = useTranslation()
  return (
    <Sheet open={open} onClose={onClose}>
      <Card className="py-1">
        <Row
          start={<Dot icon="camera-fill" />}
          title={t('photo.camera')}
          onPress={() => onPick('camera')}
        />
        <Divider />
        <Row
          start={<Dot icon="image-fill" />}
          title={t('photo.library')}
          onPress={() => onPick('library')}
        />
      </Card>
    </Sheet>
  )
}

function Thumb({ garage, id, onRemove }: { garage: string; id: string; onRemove: () => void }) {
  const uri = useMediaUri(garage, id)
  const { t } = useTranslation()
  return (
    <Press onPress={onRemove} accessibilityLabel={`${t('delete')}, ${t('log.photo')}`}>
      <Image
        source={uri ? { uri } : null}
        style={{ width: 52, height: 52, borderRadius: 13 }}
        contentFit="cover"
      />
      <View className="absolute -top-1.5 -right-1.5 h-5 w-5 items-center justify-center rounded-full bg-cta">
        <Icon name="x-bold" size={11} tone="on-cta" />
      </View>
    </Press>
  )
}
