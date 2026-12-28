import type { Entry, Vehicle } from '@kete/shared'
import { useKeepAwake } from 'expo-keep-awake'
import { useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { blankEntry, useActions } from '@/data'
import { useThisVehicle } from '@/features/useThisVehicle'
import { haptic } from '@/lib/haptics'
import { groupTile, useTheme } from '@/theme'
import {
  Button,
  ButtonRow,
  Card,
  Icon,
  Num,
  Press,
  RoundButton,
  Row,
  Rows,
  Screen,
  Text,
  Ticks,
  TopBar,
} from '@/ui'

const STEPS = [
  ['rinse', 5],
  ['foam', 9],
  ['wheels', 10],
  ['buckets', 12],
  ['rinse2', 5],
  ['dry', 8],
] as const

export default function HomeWashRoute() {
  const vehicle = useThisVehicle()
  return vehicle ? <HomeWash vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

/** Wet hands and a phone on the boot lid: one big button, and the screen stays on. */
function HomeWash({ vehicle }: { vehicle: Vehicle }) {
  useKeepAwake()
  const { t } = useTranslation()
  const router = useRouter()
  const { color } = useTheme()
  const { saveEntry } = useActions()
  // When each step began, so locking the phone loses nothing.
  const [begun, setBegun] = useState<number[]>(() => [Date.now()])
  const [paused, setPaused] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now)
  const step = begun.length - 1
  useEffect(() => {
    if (paused !== null) return
    const timer = setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(timer)
  }, [paused])
  const end = paused ?? now
  const seconds = Math.max(0, Math.floor((end - (begun[0] ?? end)) / 1000))
  const planned = useMemo(() => STEPS.reduce((sum, [, m]) => sum + m, 0), [])
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

  const next = () => {
    haptic.firm()
    if (paused !== null) resume()
    if (step + 1 < STEPS.length) {
      setBegun((b) => [...b, Date.now()])
      return
    }
    const entry: Entry = {
      ...blankEntry(vehicle, null),
      kind: 'wash',
      detail: {
        type: 'home',
        by: 'me',
        extras: [],
        // A wash left running for a week is more minutes than the server takes.
        minutes: Math.min(10_000, Math.max(1, Math.round(seconds / 60))),
      },
    }
    saveEntry(entry)
    router.replace({ pathname: '/entry/[id]', params: { id: entry.id, fresh: '1' } })
  }
  const resume = () => {
    if (paused === null) return
    const gap = Date.now() - paused
    setBegun((b) => b.map((x) => x + gap))
    setPaused(null)
    setNow(Date.now())
  }
  const following = STEPS[step + 1]?.[0]
  return (
    <Screen
      face="laut"
      bar={<TopBar close />}
      hero={
        <View className="gap-2 px-[22px] pt-3 pb-9">
          <Text variant="label">{t('wash.atHome')}</Text>
          <Num variant="hero" value={clock} />
          <Ticks
            total={planned}
            height={30}
            runs={[{ count: Math.min(planned, Math.round(seconds / 60)), color: '#FFFFFF' }]}
          />
        </View>
      }
      footer={
        <ButtonRow>
          <View className="flex-1">
            <Button
              title={
                following
                  ? t('wash.next', { step: t(`wash.steps.${following}`).toLowerCase() })
                  : t('wash.finish')
              }
              onPress={next}
            />
          </View>
          <RoundButton
            size={58}
            look="quiet"
            icon={paused === null ? 'pause-fill' : 'play-fill'}
            label={t(paused === null ? 'wash.pause' : 'wash.resume')}
            onPress={() => (paused === null ? setPaused(Date.now()) : resume())}
          />
        </ButtonRow>
      }
    >
      <Card className="py-1">
        <Rows>
          {STEPS.map(([name, minutes], i) => {
            const done = i < step
            const spent = done
              ? Math.max(1, Math.round(((begun[i + 1] ?? end) - (begun[i] ?? end)) / 60_000))
              : minutes
            return (
              <Press
                key={name}
                feel="none"
                disabled={!done}
                onPress={() => setBegun((b) => b.slice(0, i + 1))}
                accessibilityLabel={t(`wash.steps.${name}`)}
              >
                <Row
                  start={
                    done ? (
                      <Icon name="check-circle-fill" size={29} color={groupTile.wash.background} />
                    ) : (
                      <View
                        className="rounded-full"
                        style={{
                          width: 27,
                          height: 27,
                          borderWidth: i === step ? 8 : 2.5,
                          borderColor: i === step ? groupTile.wash.background : color.ink4,
                        }}
                      />
                    )
                  }
                  title={
                    <Text variant="label" tone={i > step ? 'ink3' : 'ink'}>
                      {t(`wash.steps.${name}`)}
                    </Text>
                  }
                  end={
                    <Text
                      variant={i === step ? 'small' : 'support'}
                      tone={i === step ? 'info' : 'ink3'}
                    >
                      {i === step ? t('now') : t('wash.minutes', { count: spent })}
                    </Text>
                  }
                />
              </Press>
            )
          })}
        </Rows>
      </Card>
    </Screen>
  )
}
