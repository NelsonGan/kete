import { formatKm, formatRm, splitEvenly, type Trip, type TripPerson } from '@kete/shared'
import * as Linking from 'expo-linking'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Share, View } from 'react-native'
import { useActions, useTable, useVehicle } from '@/data'
import { useTheme } from '@/theme'
import {
  Avatar,
  Button,
  ButtonRow,
  Card,
  Field,
  Icon,
  Money,
  RoundButton,
  Row,
  Rows,
  Screen,
  Sheet,
  Text,
  Ticks,
  TopBar,
  useLeave,
} from '@/ui'

export default function SplitRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const trip = useTable('trip')[id]
  return trip ? <Split trip={trip} /> : <Screen bar={<TopBar />} />
}

function Split({ trip }: { trip: Trip }) {
  const { t } = useTranslation()
  const { color } = useTheme()
  const leave = useLeave()
  const { write } = useActions()
  const vehicle = useVehicle(trip.vehicle_id)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const total = trip.energy_sen + trip.toll_sen
  const shares = splitEvenly(total, trip.people.length)
  // The one who paid carries the odd sen, so everyone else owes the same amount.
  const each = shares.at(-1) ?? total
  const set = (people: TripPerson[]) => write({ table: 'trip', put: { ...trip, people } })
  const where = t(trip.both_ways ? 'split.and' : 'split.one', {
    to: trip.to_name,
    km: formatKm(trip.km),
  })
  const message = t(vehicle?.power === 'ev' ? 'split.messageEv' : 'split.message', {
    trip: `${trip.from_name} – ${where}`,
    energy: formatRm(trip.energy_sen),
    toll: formatRm(trip.toll_sen),
    total: formatRm(total),
    each: formatRm(each),
  })
  const send = async () => {
    const url = `whatsapp://send?text=${encodeURIComponent(message)}`
    if (await Linking.canOpenURL(url).catch(() => false)) await Linking.openURL(url)
    else await Share.share({ message })
  }
  const add = () => {
    const clean = name.trim()
    if (clean) set([...trip.people, { name: clean, paid_sen: 0, settled: false }])
    setName('')
    setAdding(false)
  }
  const groups = trip.people.length
  const perGroup = Math.max(3, Math.floor(48 / groups))
  return (
    <Screen
      face="jalan"
      bar={
        <TopBar
          title={t('split.title')}
          action={{
            icon: 'trash-fill',
            label: t('delete'),
            onPress: () => {
              write({ table: 'trip', del: { id: trip.id, garage_id: trip.garage_id } })
              leave()
            },
          }}
        />
      }
      hero={
        <View className="gap-2 px-[22px] pt-4 pb-9">
          <Text variant="label">{t('split.each')}</Text>
          <Money sen={each} variant="hero" />
          <Ticks
            total={perGroup * groups}
            height={36}
            gapAfter={Array.from({ length: groups - 1 }, (_, i) => perGroup * (i + 1))}
            runs={[{ count: perGroup * groups, color: '#FFFFFF' }]}
          />
          <View className="flex-row justify-between pt-1">
            <Text variant="small" numberOfLines={1} style={{ flex: 1 }}>
              {where}
            </Text>
            <Text variant="small">{formatRm(total)}</Text>
          </View>
        </View>
      }
      footer={
        <ButtonRow>
          <View className="flex-1">
            <Button icon="whatsapp-logo-fill" title={t('split.send')} onPress={() => void send()} />
          </View>
          <RoundButton
            size={58}
            look="quiet"
            icon="export-bold"
            label={t('share')}
            onPress={() => void Share.share({ message })}
          />
        </ButtonRow>
      }
    >
      <Card className="py-1">
        <Rows>
          {trip.people.map((person, i) => (
            <Row
              // biome-ignore lint/suspicious/noArrayIndexKey: two friends can share a name
              key={`${person.name}${i}`}
              start={<Avatar name={person.name} index={i} size={46} />}
              title={person.name}
              detail={
                i === 0 ? t('split.drove') : person.settled ? t('split.paid') : t('split.notYet')
              }
              end={
                i === 0 ? null : person.settled ? (
                  <Icon name="check-circle-fill" size={27} color={color.ok} />
                ) : (
                  <Text variant="label">{formatRm(each)}</Text>
                )
              }
              onPress={
                i === 0
                  ? undefined
                  : () =>
                      set(
                        trip.people.map((p, at) => (at === i ? { ...p, settled: !p.settled } : p)),
                      )
              }
            />
          ))}
          <Row
            start={
              <View className="h-[46px] w-[46px] items-center justify-center rounded-full bg-inset">
                <Icon name="plus-bold" size={20} />
              </View>
            }
            title={t('split.add')}
            onPress={() => setAdding(true)}
          />
        </Rows>
      </Card>
      {groups > 1 ? (
        <Button
          look="quiet"
          size="md"
          title={t('split.remove', { name: trip.people.at(-1)?.name ?? '' })}
          onPress={() => set(trip.people.slice(0, -1))}
        />
      ) : null}
      <Sheet
        open={adding}
        onClose={() => setAdding(false)}
        title={t('split.add')}
        footer={<Button title={t('add')} disabled={!name.trim()} onPress={add} />}
      >
        <Field
          autoFocus
          label={t('split.name')}
          value={name}
          onChangeText={setName}
          maxLength={60}
          returnKeyType="done"
          onSubmitEditing={add}
        />
      </Sheet>
    </Screen>
  )
}
