import { FREE, formatKm, formatKwh, formatLitres, PRO, type ScanResult } from '@kete/shared'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import * as Linking from 'expo-linking'
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  ApiError,
  photoForReading,
  useAccount,
  useCurrentVehicle,
  useScan,
  useSession,
} from '@/data'
import { authHeader } from '@/data/api'
import { draftFromScan, formFor, leaveDraft } from '@/features/log/draft'
import { PhotoConsentWords, photoAllowed, usePhotoConsent } from '@/features/scan/PhotoConsent'
import { takeShared } from '@/features/share-in/useSharedIn'
import { track } from '@/lib/analytics'
import { shortDate } from '@/lib/dates'
import { reportError } from '@/lib/errors'
import { haptic } from '@/lib/haptics'
import { YELLOW } from '@/theme'
import {
  Button,
  ButtonRow,
  Column,
  Empty,
  FacePanel,
  Icon,
  Loader,
  Money,
  Notice,
  Num,
  OffFace,
  Press,
  RoundButton,
  Tag,
  Text,
} from '@/ui'

type Problem = 'unclear' | 'limit' | 'offline' | 'failed'

/** One camera for a pump, a dashboard, a charger or any receipt. Nobody says first which it is. */
export default function Scan() {
  const { t } = useTranslation()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const params = useLocalSearchParams<{ vehicle?: string }>()
  const [current] = useCurrentVehicle()
  const { data: account } = useAccount()
  const [permission, ask] = useCameraPermissions()
  const camera = useRef<CameraView>(null)
  const scan = useScan()
  const [light, setLight] = useState(false)
  const [photo, setPhoto] = useState<string | null>(null)
  const [read, setRead] = useState<ScanResult | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [allowed, allow] = usePhotoConsent()
  const [asking, setAsking] = useState(false)
  const id = useSession().user?.id ?? ''
  // Its own types leave out the events every screen in a stack has.
  const navigation = useNavigation<{
    addListener: (event: 'beforeRemove', listener: () => void) => () => void
  }>()
  const open = useRef(true)
  useEffect(() => {
    open.current = true
    const shut = () => {
      open.current = false
    }
    // Before it has slid away, whichever way it was closed.
    const stop = navigation.addListener('beforeRemove', shut)
    return () => {
      stop()
      shut()
    }
  }, [navigation])
  const close = () => router.back()
  const [shared] = useState(() => takeShared('picture'))

  /** Shows the photo. It is sent only once the driver has agreed to who reads it. */
  const look = async (uri: string) => {
    setPhoto(uri)
    if (allowed) await readPhoto(uri)
    else setAsking(true)
  }
  const agree = () => {
    allow(true)
    setAsking(false)
    if (photo) void readPhoto(photo)
  }
  const readPhoto = async (uri: string) => {
    setProblem(null)
    setRead(null)
    try {
      const bytes = await photoForReading(uri)
      // Closed, signed out or no longer allowed while the photo was made smaller.
      if (!open.current || !authHeader().authorization) return
      if (!photoAllowed(id)) return setAsking(true)
      const { result } = await scan.mutateAsync(bytes)
      track('Photo Read', { outcome: result.kind === 'unclear' ? 'unclear' : 'read' })
      if (result.kind === 'unclear') {
        haptic.warn()
        setProblem('unclear')
      } else {
        haptic.done()
        setRead(result)
      }
    } catch (error) {
      haptic.warn()
      const api = error instanceof ApiError ? error : null
      const why = api?.offline ? 'offline' : api?.status === 402 ? 'limit' : 'failed'
      track('Photo Read', { outcome: why })
      if (api?.offline) setProblem('offline')
      else if (api?.status === 402) setProblem('limit')
      else {
        reportError(error, { where: 'scan' })
        setProblem('failed')
      }
    }
  }
  // Sent here by another app: read at once, with no camera in between.
  const first = useRef(look)
  useEffect(() => {
    if (shared) void first.current(shared.uri)
  }, [shared])
  const take = async () => {
    haptic.firm()
    const shot = await camera.current
      ?.takePictureAsync({ quality: 0.9, shutterSound: false })
      .catch(() => null)
    if (shot) await look(shot.uri)
  }
  const choose = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 })
    if (!result.canceled && result.assets[0]) await look(result.assets[0].uri)
  }
  const again = () => {
    setPhoto(null)
    setRead(null)
    setProblem(null)
  }
  const use = () => {
    if (!read || !photo) return
    const draft = { ...draftFromScan(read, photo), vehicle_id: params.vehicle ?? current?.id }
    leaveDraft(draft)
    router.replace(formFor(draft) as '/log/fuel')
  }
  const byHand = () => router.replace(current?.power === 'ev' ? '/log/charge' : '/log/fuel')

  if (permission && !permission.granted && !photo) {
    return (
      <View
        className="flex-1 bg-canvas"
        style={{ paddingTop: insets.top + 4, paddingBottom: Math.max(16, insets.bottom + 4) }}
      >
        <Column className="flex-1 px-gutter">
          <View className="items-start">
            <RoundButton icon="x-bold" label={t('close')} onPress={close} />
          </View>
          <View className="flex-1 justify-center">
            <Empty icon="camera-fill" title={t('scan.askTitle')} detail={t('scan.askDetail')} />
          </View>
          <View className="gap-2.5">
            <Button
              title={t(permission.canAskAgain ? 'scan.allow' : 'scan.openSettings')}
              onPress={() => void (permission.canAskAgain ? ask() : Linking.openSettings())}
            />
            <Button look="quiet" title={t('photo.library')} onPress={() => void choose()} />
          </View>
        </Column>
      </View>
    )
  }

  const left =
    account && !account.pro ? Math.max(0, account.scans.limit - account.scans.used) : null
  return (
    <FacePanel face="malam" className="flex-1">
      <StatusBar style="light" />
      {photo ? (
        <Image
          source={{ uri: photo }}
          style={{ position: 'absolute', inset: 0 }}
          contentFit="cover"
        />
      ) : permission?.granted ? (
        <CameraView
          ref={camera}
          style={{ position: 'absolute', inset: 0 }}
          facing="back"
          enableTorch={light}
          animateShutter={false}
        />
      ) : null}
      <View
        className="flex-row items-center justify-between px-[18px]"
        style={{ paddingTop: insets.top + 6 }}
      >
        <Glass>
          <RoundButton icon="x-bold" label={t('close')} onPress={close} />
        </Glass>
        {photo ? null : (
          <View
            className="h-10 justify-center rounded-full px-4"
            style={{ backgroundColor: 'rgba(16,19,23,0.62)' }}
          >
            <Text variant="small" color="#FFFFFF">
              {t('scan.hold')}
            </Text>
          </View>
        )}
        {photo ? (
          <View className="w-11" />
        ) : (
          <Glass>
            <RoundButton
              look={light ? 'yellow' : 'card'}
              icon="lightning-fill"
              label={t('scan.light')}
              onPress={() => setLight(!light)}
            />
          </Glass>
        )}
      </View>
      <View className="flex-1" />
      {photo ? (
        !asking ? (
          <Answer
            read={read}
            problem={problem}
            pro={account?.pro ?? false}
            onUse={use}
            onAgain={again}
            onByHand={byHand}
          />
        ) : (
          <Panel>
            <PhotoConsentWords />
            <Button title={t('scan.consentAllow')} onPress={agree} />
            <Button look="quiet" title={t('scan.byHand')} onPress={byHand} />
          </Panel>
        )
      ) : (
        <View
          className="items-center gap-4 px-6"
          style={{ paddingBottom: Math.max(24, insets.bottom + 10) }}
        >
          <Text
            variant="small"
            color="#FFFFFF"
            center
            style={{ textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 }}
          >
            {t('scan.hint')}
          </Text>
          <View className="w-full flex-row items-center justify-between px-4">
            <Glass>
              <RoundButton
                size={52}
                icon="image-fill"
                label={t('photo.library')}
                onPress={() => void choose()}
              />
            </Glass>
            <Press
              feel="none"
              onPress={() => void take()}
              accessibilityLabel={t('photo.camera')}
              className="h-[82px] w-[82px] items-center justify-center rounded-full"
              style={{ borderWidth: 5, borderColor: '#FFFFFF' }}
            >
              <View
                className="h-[62px] w-[62px] rounded-full"
                style={{ backgroundColor: YELLOW }}
              />
            </Press>
            <Glass>
              <RoundButton
                size={52}
                icon="keyboard-bold"
                label={t('scan.byHand')}
                onPress={byHand}
              />
            </Glass>
          </View>
          {left !== null ? (
            <Text variant="caption" color="rgba(255,255,255,0.8)">
              {t('scan.left', { count: Math.min(left, FREE.scansPerMonth) })}
            </Text>
          ) : null}
        </View>
      )}
    </FacePanel>
  )
}

const Glass = ({ children }: { children: React.ReactNode }) => (
  <View className="rounded-full" style={{ backgroundColor: 'rgba(16,19,23,0.55)' }}>
    {children}
  </View>
)

/** What comes up over the photo. */
function Panel({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets()
  return (
    <OffFace>
      <View
        className="gap-4 rounded-t-sheet bg-canvas px-gutter pt-6"
        style={{ paddingBottom: Math.max(18, insets.bottom + 6) }}
      >
        {children}
      </View>
    </OffFace>
  )
}

/** What it made of the photo, to be looked over before any of it is used. */
function Answer({
  read,
  problem,
  pro,
  onUse,
  onAgain,
  onByHand,
}: {
  read: ScanResult | null
  problem: Problem | null
  pro: boolean
  onUse: () => void
  onAgain: () => void
  onByHand: () => void
}) {
  const { t } = useTranslation()
  const router = useRouter()
  return (
    <Panel>
      {!read && !problem ? (
        <View className="items-center gap-4 py-8">
          <Loader label={t('scan.reading')} />
          <Text variant="label">{t('scan.reading')}</Text>
        </View>
      ) : null}
      {problem ? (
        <>
          <Notice
            look={problem === 'limit' ? 'card' : 'warn'}
            icon={
              problem === 'offline'
                ? 'cloud-slash-fill'
                : problem === 'limit'
                  ? 'crown-simple-fill'
                  : 'warning-fill'
            }
            title={t(
              problem === 'limit'
                ? pro
                  ? 'scan.limitProTitle'
                  : 'scan.limitTitle'
                : problem === 'offline'
                  ? 'offline'
                  : 'scan.unclear',
            )}
            detail={t(
              problem === 'limit'
                ? pro
                  ? 'scan.limitProDetail'
                  : 'scan.limitDetail'
                : problem === 'offline'
                  ? 'scan.offline'
                  : problem === 'failed'
                    ? 'scan.failed'
                    : 'scan.unclearDetail',
              { most: formatKm(PRO.scansPerMonth) },
            )}
          />
          {problem === 'limit' && pro ? null : problem === 'limit' ? (
            <Button title={t('pro.buy')} onPress={() => router.replace('/settings/pro')} />
          ) : (
            <Button title={t('scan.again')} onPress={onAgain} />
          )}
          <Button look="quiet" title={t('scan.byHand')} onPress={onByHand} />
        </>
      ) : null}
      {read ? (
        <>
          <View className="flex-row items-center justify-between gap-2">
            <Text variant="fact" accessibilityRole="header" style={{ flex: 1 }}>
              {t(`scan.${read.kind as 'pump'}`)}
            </Text>
            {read.adds_up === null ? null : (
              <Tag
                light={read.adds_up ? 'green' : 'amber'}
                title={t(read.adds_up ? 'scan.addsUp' : 'scan.checkThese')}
              />
            )}
          </View>
          <Facts read={read} />
          {read.merchant || read.date ? (
            <View className="flex-row items-center gap-2">
              <Icon name="map-pin-fill" size={19} tone="ink2" />
              <Text tone="ink2" numberOfLines={1} style={{ flex: 1 }}>
                {[read.merchant, read.date ? shortDate(read.date) : null]
                  .filter(Boolean)
                  .join(', ')}
              </Text>
            </View>
          ) : null}
          <ButtonRow>
            <View className="flex-1">
              <Button title={t('scan.use')} onPress={onUse} />
            </View>
            <RoundButton
              size={58}
              look="quiet"
              icon="arrows-clockwise-bold"
              label={t('scan.again')}
              onPress={onAgain}
            />
          </ButtonRow>
        </>
      ) : null}
    </Panel>
  )
}

function Facts({ read }: { read: ScanResult }) {
  const { t } = useTranslation()
  const facts: { label: string; value: React.ReactNode }[] = []
  if (read.odometer_km !== null && read.kind === 'odometer') {
    facts.push({
      label: t('log.odometer'),
      value: <Num value={formatKm(read.odometer_km)} unit="km" />,
    })
  }
  if (read.amount_sen !== null)
    facts.push({ label: t('scan.paid'), value: <Money sen={read.amount_sen} /> })
  if (read.litres_ml !== null) {
    facts.push({
      label: t('scan.pumped'),
      value: <Num value={formatLitres(read.litres_ml, 2)} unit="L" />,
    })
  }
  if (read.price_sen !== null)
    facts.push({ label: t('scan.price'), value: <Money sen={read.price_sen} /> })
  if (read.energy_wh !== null) {
    facts.push({
      label: t('scan.energy'),
      value: <Num value={formatKwh(read.energy_wh)} unit="kWh" />,
    })
  }
  if (read.soc_to !== null) {
    facts.push({
      label: t('scan.battery'),
      value: <Num value={`${read.soc_from ?? '?'}–${read.soc_to}`} unit="%" />,
    })
  }
  if (read.until)
    facts.push({
      label: t('scan.until'),
      value: <Text variant="label">{shortDate(read.until)}</Text>,
    })
  return (
    <View className="flex-row flex-wrap gap-2">
      {facts.slice(0, 4).map((fact) => (
        <View
          key={fact.label}
          className="min-w-[96px] flex-1 gap-1 rounded-[20px] bg-card px-3.5 py-3"
        >
          <Text variant="caption" tone="ink2">
            {fact.label}
          </Text>
          {fact.value}
        </View>
      ))}
    </View>
  )
}
