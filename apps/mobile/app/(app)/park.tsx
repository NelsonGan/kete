import type { Entry, Vehicle } from '@kete/shared'
import * as Linking from 'expo-linking'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Platform, View } from 'react-native'
import { blankEntry, useActions, useDriver, useVehicle } from '@/data'
import { AmountSheet } from '@/features/log/Paid'
import { PlaceMap } from '@/features/map/PlaceMap'
import { PARK_NOTICE, type Spot, saveSpot, useSpot, WARN_MINUTES } from '@/features/park/spot'
import { useSpan } from '@/features/park/useSpan'
import { useThisVehicle } from '@/features/useThisVehicle'
import { sayClock } from '@/lib/dates'
import { type Position, useLocation } from '@/lib/location'
import { cancelNotice, notifyAt } from '@/lib/notify'
import {
  Button,
  Card,
  Chip,
  ChipWrap,
  Field,
  Icon,
  Money,
  Notice,
  Num,
  Progress,
  Row,
  Screen,
  Section,
  Text,
  Tile,
  TopBar,
  useLeave,
  VehicleArt,
} from '@/ui'

export default function ParkRoute() {
  const spot = useSpot()
  const current = useThisVehicle()
  const parked = useVehicle(spot?.vehicleId)
  if (spot && parked) return <Parked spot={spot} vehicle={parked} />
  return current ? <ParkHere vehicle={current} /> : <Screen bar={<TopBar />} />
}

const HOUR = 3_600_000
const LIMITS = [0.5, 1, 2, 3, 5]

/** Warns before the time is up, and again when it is moved. */
function useWarn(vehicle: Vehicle) {
  const { t } = useTranslation()
  return (until: number | null, where: string | null) => {
    void cancelNotice(PARK_NOTICE)
    if (until === null) return
    void notifyAt(
      {
        id: PARK_NOTICE,
        at: until - WARN_MINUTES * 60_000,
        title: t('park.warn', { count: WARN_MINUTES }),
        body: t('park.warnBody', { plate: vehicle.plate, where: where ? `, ${where}` : '' }),
        url: '/park',
      },
      'parking',
    )
  }
}

function Spotted({
  lat,
  lon,
  vehicle,
  me,
}: {
  lat: number
  lon: number
  vehicle: Vehicle
  me: Position | null
}) {
  return (
    <View className="overflow-hidden rounded-card" style={{ height: 230 }}>
      <PlaceMap
        still
        centre={{ lat, lon }}
        me={me}
        zoom={16}
        pins={[
          {
            id: 'car',
            lat,
            lon,
            on: true,
            children: (
              <View className="items-center rounded-[20px] bg-card px-2.5 pt-2 pb-1">
                <VehicleArt vehicle={vehicle} width={76} shadow={false} />
              </View>
            ),
          },
        ]}
      />
    </View>
  )
}

function ParkHere({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const span = useSpan()
  const leave = useLeave()
  const { saveEntry } = useActions()
  const driver = useDriver(vehicle)
  const warn = useWarn(vehicle)
  const { state, ask, fresh } = useLocation({ watch: true })
  const [hours, setHours] = useState<number | null>(null)
  const [where, setWhere] = useState('')
  const [paid, setPaid] = useState(0)
  const [typing, setTyping] = useState(false)

  const save = () => {
    const now = Date.now()
    const note = where.trim() || null
    const until = hours === null ? null : now + hours * HOUR
    saveSpot({
      vehicleId: vehicle.id,
      at: now,
      lat: fresh?.lat ?? null,
      lon: fresh?.lon ?? null,
      until,
      where: note,
    })
    warn(until, note)
    if (paid > 0) {
      const entry: Entry = {
        ...blankEntry(vehicle, driver, now),
        kind: 'parking',
        amount_sen: paid,
        place_name: note,
        detail: hours === null ? {} : { minutes: hours * 60 },
      }
      saveEntry(entry)
    }
    leave()
  }
  return (
    <Screen
      keyboard
      bar={<TopBar title={t('park.title')} close />}
      footer={<Button title={t('park.save')} icon="map-pin-fill" onPress={save} />}
    >
      {fresh ? (
        <Spotted lat={fresh.lat} lon={fresh.lon} vehicle={vehicle} me={null} />
      ) : (
        <Notice
          icon="map-pin-fill"
          title={t('park.noSpot')}
          end={
            state === 'ask' ? (
              <Button size="sm" title={t('nearby.use')} onPress={() => void ask()} />
            ) : null
          }
        />
      )}
      <Section title={t('park.limit')}>
        <ChipWrap>
          <Chip title={t('park.none')} on={hours === null} onPress={() => setHours(null)} />
          {LIMITS.map((h) => (
            <Chip key={h} title={span(h * HOUR)} on={hours === h} onPress={() => setHours(h)} />
          ))}
        </ChipWrap>
      </Section>
      <Field
        label={t('park.where')}
        placeholder="B2, C14"
        value={where}
        onChangeText={setWhere}
        maxLength={80}
        returnKeyType="done"
      />
      <Card className="py-1">
        <Row
          start={<Tile group="toll" size={42} />}
          title={t('park.paid')}
          detail={t('optional')}
          onPress={() => setTyping(true)}
          end={paid > 0 ? <Money sen={paid} /> : <Icon name="plus-bold" size={20} tone="ink3" />}
        />
      </Card>
      <AmountSheet
        open={typing}
        onClose={() => setTyping(false)}
        title={t('park.paid')}
        value={paid}
        onChange={setPaid}
        maxDigits={3}
      />
    </Screen>
  )
}

function Parked({ spot, vehicle }: { spot: Spot; vehicle: Vehicle }) {
  const { t } = useTranslation()
  const span = useSpan()
  const router = useRouter()
  const leave = useLeave()
  const warn = useWarn(vehicle)
  const { position } = useLocation({ watch: true })
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(timer)
  }, [])
  const left = spot.until === null ? null : spot.until - now
  const since = now - spot.at
  const extend = (ms: number) => {
    const until = Math.max(spot.until ?? now, now) + ms
    saveSpot({ ...spot, until })
    warn(until, spot.where)
  }
  const back = () => {
    void cancelNotice(PARK_NOTICE)
    saveSpot(null)
    leave()
  }
  const walk = () => {
    const to = `${spot.lat},${spot.lon}`
    void Linking.openURL(
      Platform.OS === 'ios'
        ? `https://maps.apple.com/?daddr=${to}&dirflg=w`
        : `https://www.google.com/maps/dir/?api=1&destination=${to}&travelmode=walking`,
    )
  }
  return (
    <Screen
      bar={
        <TopBar
          title={t('park.title')}
          action={{
            icon: 'plus-bold',
            label: t('log.parking'),
            onPress: () => router.push('/log/toll?kind=parking'),
          }}
        />
      }
      footer={
        <>
          {spot.lat !== null ? (
            <Button
              look="quiet"
              title={t('park.walk')}
              icon="navigation-arrow-fill"
              onPress={walk}
            />
          ) : null}
          <Button title={t('park.back')} onPress={back} />
        </>
      }
    >
      {spot.lat !== null && spot.lon !== null ? (
        <Spotted lat={spot.lat} lon={spot.lon} vehicle={vehicle} me={position} />
      ) : null}
      <Card className="gap-2">
        <Text variant="support" tone="ink2">
          {since < 60_000 ? t('park.justNow') : t('park.parked', { time: span(since) })}
        </Text>
        {left !== null && spot.until !== null ? (
          <>
            <Num
              variant="title"
              value={
                left > 0
                  ? t('park.endsIn', { time: span(left) })
                  : t('park.ended', { time: span(-left) })
              }
              tone={left > WARN_MINUTES * 60_000 ? 'ink' : 'bad'}
            />
            <Progress value={since / (spot.until - spot.at)} height={22} />
            <Text variant="support" tone="ink2">
              {`${t('park.limit')} ${sayClock(spot.until)}`}
            </Text>
          </>
        ) : null}
        {spot.where ? <Text variant="fact">{spot.where}</Text> : null}
      </Card>
      <ChipWrap>
        {[0.5, 1].map((h) => (
          <Chip
            key={h}
            title={t('park.more', { time: span(h * HOUR) })}
            icon="plus-bold"
            onPress={() => extend(h * HOUR)}
          />
        ))}
      </ChipWrap>
    </Screen>
  )
}
