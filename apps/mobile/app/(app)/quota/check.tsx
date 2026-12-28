import {
  formatLitres,
  type Person,
  QUOTA_TOLERANCE_ML,
  quotaState,
  validateRow,
} from '@kete/shared'
import * as Linking from 'expo-linking'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Share, View } from 'react-native'
import { useActions, usePeople, useReference, useTable } from '@/data'
import { sayDate } from '@/lib/dates'
import { haptic } from '@/lib/haptics'
import { useTheme } from '@/theme'
import {
  Button,
  Card,
  type Key,
  Keypad,
  Notice,
  Num,
  press,
  Row,
  Rows,
  Screen,
  Text,
  Ticks,
  Tile,
  TopBar,
  useToast,
} from '@/ui'

export default function CheckRoute() {
  const { person: id } = useLocalSearchParams<{ person?: string }>()
  const people = usePeople()
  const person = people.find((p) => p.id === id) ?? people.find((p) => p.budi)
  return person ? (
    <Check person={person} others={people.filter((p) => p.id !== person.id)} />
  ) : (
    <Screen bar={<TopBar />} />
  )
}

/** Types in the official figure, and says plainly what does not add up. */
function Check({ person, others }: { person: Person; others: Person[] }) {
  const { t } = useTranslation()
  const router = useRouter()
  const toast = useToast()
  const { color } = useTheme()
  const { write } = useActions()
  const { reference } = useReference()
  const entries = Object.values(useTable('entry'))
  const [text, setText] = useState('')
  const [checked, setChecked] = useState<number | null>(null)

  const now = Date.now()
  const at = (balance: number | null) =>
    quotaState(
      { ...person, balance_ml: balance, balance_at: balance === null ? null : now },
      entries,
      reference.budi95.quota,
      now,
    )
  const logged = at(null)

  const keep = (balance: number) =>
    write({ table: 'person', put: { ...person, balance_ml: balance, balance_at: now } })
  const submit = () => {
    const balance = Math.round(Number(text || '0') * 1000)
    const state = at(balance)
    keep(balance)
    if (Math.abs(state.unexplainedMl) <= QUOTA_TOLERANCE_ML) {
      haptic.done()
      toast({ title: t('check.matched') })
      router.back()
    } else {
      haptic.warn()
      setChecked(balance)
    }
  }

  if (checked === null) {
    // Some drivers have more than the usual quota, so only what cannot be kept is refused.
    const tooMuch = !validateRow('person', {
      ...person,
      balance_ml: Math.round(Number(text || '0') * 1000),
      balance_at: now,
    }).ok
    return (
      <Screen
        bar={<TopBar title={t('check.title')} close />}
        footer={<Button title={t('next')} disabled={text === '' || tooMuch} onPress={submit} />}
      >
        <View className="gap-2 pt-2">
          <Text variant="title" accessibilityRole="header">
            {t('check.ask')}
          </Text>
          <Text tone="ink2">{t('check.askDetail')}</Text>
        </View>
        <View className="items-center py-2">
          <Num
            variant="large"
            value={text || formatLitres(Math.round(logged.leftMl / 1000) * 1000)}
            unit="L"
            tone={text ? 'ink' : 'ink4'}
          />
        </View>
        <Keypad
          onKey={(key: Key) =>
            setText((before) => press(before, key, { decimals: 2, maxDigits: 4 }))
          }
          labels={{ back: t('backspace'), point: t('point') }}
        />
        <Button
          look="quiet"
          size="md"
          icon="arrow-up-right-bold"
          title={t('quota.portal')}
          onPress={() => void Linking.openURL(reference.links.budi)}
        />
      </Screen>
    )
  }

  const state = at(checked)
  const gap = state.unexplainedMl
  const total = 60
  const ticks = (ml: number) => Math.min(total, Math.round((ml / state.quotaMl) * total))
  const said = state.quotaMl - checked
  const litres = formatLitres(Math.round(Math.abs(gap) / 100) * 100)
  if (gap < 0) {
    return (
      <Screen
        bar={<TopBar title={t('check.title')} close />}
        footer={<Button title={t('done')} onPress={() => router.back()} />}
      >
        <Notice
          icon="info-fill"
          title={t('check.over')}
          detail={t('check.overDetail', { litres })}
        />
        <Compare logged={logged.usedMl} said={said} ticks={ticks} total={total} />
      </Screen>
    )
  }
  return (
    <Screen
      face="merah"
      bar={<TopBar title={t('check.title')} close />}
      hero={
        <View className="gap-1 px-[22px] pt-4 pb-9">
          <Text variant="label">{t('check.missing')}</Text>
          <Num variant="hero" value={litres} unit="L" />
          <View className="pt-1 pb-3">
            <Ticks
              total={Math.max(8, Math.min(40, Math.round(gap / 1000)))}
              height={34}
              stroke={4}
              runs={[{ count: 40, color: '#FFFFFF' }]}
            />
          </View>
          <Text>{t('check.missingDetail', { day: sayDate(state.resetsOn) })}</Text>
        </View>
      }
      footer={
        <Button
          look="danger"
          title={t('check.report')}
          onPress={() => void Linking.openURL(reference.links.budi)}
        />
      }
    >
      <Compare logged={logged.usedMl} said={said} ticks={ticks} total={total} missing={color.bad} />
      <Card className="py-1">
        <Rows>
          <Row
            start={<Tile icon="gas-pump-fill" />}
            title={t('check.forgot')}
            titleLines={2}
            end={
              <Button
                size="sm"
                look="quiet"
                title={t('check.addIt')}
                onPress={() => router.push('/log/fuel')}
              />
            }
          />
          <Row
            start={<Tile icon="users-fill" />}
            title={t('check.lent')}
            titleLines={2}
            end={
              <Button
                size="sm"
                look="quiet"
                title={others[0] ? t('check.askName', { name: others[0].name }) : t('share')}
                onPress={() => void Share.share({ message: t('check.askMessage', { litres }) })}
              />
            }
          />
        </Rows>
      </Card>
    </Screen>
  )
}

function Compare({
  logged,
  said,
  ticks,
  total,
  missing,
}: {
  logged: number
  said: number
  ticks: (ml: number) => number
  total: number
  missing?: string
}) {
  const { t } = useTranslation()
  const { color } = useTheme()
  const line = (title: string, ml: number) => (
    <View className="flex-row items-center justify-between pb-2">
      <Text tone="ink2">{title}</Text>
      <Text variant="label">{`${formatLitres(Math.round(ml / 100) * 100)} L`}</Text>
    </View>
  )
  return (
    <Card className="gap-4">
      <View>
        {line(t('check.youLogged'), logged)}
        <Ticks total={total} height={24} runs={[{ count: ticks(logged), color: color.tick }]} />
      </View>
      <View>
        {line(t('check.mykadSays'), said)}
        <Ticks
          total={total}
          height={24}
          runs={
            missing && said > logged
              ? [
                  { count: ticks(logged), color: color.tick },
                  { count: Math.max(1, ticks(said) - ticks(logged)), color: missing },
                ]
              : [{ count: ticks(said), color: color.tick }]
          }
        />
      </View>
    </Card>
  )
}
