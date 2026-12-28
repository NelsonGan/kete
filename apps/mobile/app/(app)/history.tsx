import { dateOf, type EntryOf, entryOdometer, formatKm, type Vehicle } from '@kete/shared'
import { useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useEntries, useSummary } from '@/data'
import { useThisVehicle } from '@/features/useThisVehicle'
import { useWords } from '@/features/words'
import { longDate, today } from '@/lib/dates'
import { shareView, type ViewRef } from '@/lib/share'
import { Button, Dashes, Empty, Logo, Paper, PaperLine, Plate, Screen, Text, TopBar } from '@/ui'

export default function HistoryRoute() {
  const vehicle = useThisVehicle()
  return vehicle ? <History vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

/** Every service on one sheet of paper, for whoever buys it next. No prices: those are nobody's business. */
function History({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const words = useWords()
  const paper = useRef<ViewRef>(null)
  const { readings, odo } = useSummary(vehicle)
  const entries = useEntries(vehicle.id)
  const services = useMemo(
    () => entries.filter((e): e is EntryOf<'care'> => e.kind === 'care').slice(0, 60),
    [entries],
  )
  const km = entryOdometer(vehicle, readings)
  return (
    <Screen
      bar={<TopBar title={t('cost.selling')} />}
      footer={
        services.length ? (
          <Button
            title={t('receipt.shareRecord')}
            icon="export-bold"
            onPress={() => void shareView(paper, vehicle.plate)}
          />
        ) : undefined
      }
    >
      {services.length === 0 ? (
        <Empty icon="wrench-fill" title={t('logbook.empty')} detail={t('cost.sellingDetail')} />
      ) : (
        <View ref={paper} collapsable={false}>
          <Paper>
            <View className="flex-row items-center justify-between">
              <Plate plate={vehicle.plate} ev={vehicle.ev_plate} />
              <Logo height={22} color="#15181D" />
            </View>
            <Text variant="fact" tone="paper-ink" style={{ paddingTop: 14 }}>
              {[vehicle.make, vehicle.model, vehicle.year].filter(Boolean).join(' ')}
            </Text>
            <Text variant="scale" tone="paper-ink2" style={{ fontSize: 15, lineHeight: 21 }}>
              {`${formatKm(odo.km)} km, ${longDate(today())}`}
            </Text>
            {services.map((e) => {
              const guessed = e.odo_km === null || e.odo_source === 'guess'
              return (
                <View key={e.id}>
                  <Dashes />
                  <PaperLine
                    title={longDate(dateOf(e.at))}
                    value={`${guessed ? `${t('logbook.guess')} ` : ''}${formatKm(km(e))} km`}
                  />
                  <Text variant="scale" tone="paper-ink2" style={{ fontSize: 15, lineHeight: 21 }}>
                    {[
                      ...e.detail.items.map((i) => i.name ?? words.job(i.id)),
                      e.place_name ?? (e.detail.by === 'me' ? t('log.me') : null),
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </Text>
                </View>
              )
            })}
          </Paper>
        </View>
      )}
    </Screen>
  )
}
