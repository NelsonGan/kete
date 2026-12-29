import { dateOf, type EntryOf, entryOdometer, formatKm, type Vehicle } from '@kete/shared'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useEntries, useSummary } from '@/data'
import { historyHtml } from '@/features/history/html'
import { useThisVehicle } from '@/features/useThisVehicle'
import { useWords } from '@/features/words'
import { longDate, today } from '@/lib/dates'
import { sharePdf } from '@/lib/share'
import { Button, Dashes, Empty, Logo, Paper, PaperLine, Plate, Screen, Text, TopBar } from '@/ui'

export default function HistoryRoute() {
  const vehicle = useThisVehicle()
  return vehicle ? <History vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

/** Enough to look over. The PDF has every one. */
const SHOWN = 60

/** Every service on one sheet of paper, for whoever buys it next. No prices: those are nobody's business. */
function History({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const words = useWords()
  const { readings, odo } = useSummary(vehicle)
  const entries = useEntries(vehicle.id)
  const services = useMemo(
    () => entries.filter((e): e is EntryOf<'care'> => e.kind === 'care'),
    [entries],
  )
  const km = entryOdometer(vehicle, readings)
  const distance = (e: EntryOf<'care'>) =>
    `${e.odo_km === null || e.odo_source === 'guess' ? `${t('logbook.guess')} ` : ''}${formatKm(km(e))} km`
  const share = () => {
    const html = historyHtml({
      plate: vehicle.plate,
      vehicle: [vehicle.make, vehicle.model, vehicle.year].filter(Boolean).join(' '),
      facts: [
        [t('log.odometer'), `${odo.exact ? '' : `${t('logbook.guess')} `}${formatKm(odo.km)} km`],
        [longDate(today()), t('cost.records', { count: services.length })],
      ],
      services: services.map((e) => ({
        date: longDate(dateOf(e.at)),
        km: distance(e),
        what: e.detail.items.map((i) => i.name ?? words.job(i.id)).join(', '),
        where: e.place_name ?? (e.detail.by === 'me' ? t('log.me') : null),
      })),
      heads: {
        date: t('log.when'),
        km: t('log.odometer'),
        what: t('cost.done'),
      },
      foot: t('cost.recorded'),
    })
    void sharePdf(`${vehicle.plate.replace(/\s+/g, '-')}.pdf`, html)
  }
  return (
    <Screen
      bar={<TopBar title={t('cost.selling')} />}
      footer={
        services.length ? (
          <Button title={t('cost.sharePdf')} icon="export-bold" onPress={share} />
        ) : undefined
      }
    >
      {services.length === 0 ? (
        <Empty icon="wrench-fill" title={t('logbook.empty')} detail={t('cost.sellingDetail')} />
      ) : (
        <View>
          <Paper>
            <View className="flex-row items-center justify-between">
              <Plate plate={vehicle.plate} ev={vehicle.ev_plate} />
              <Logo height={22} color="#15181D" />
            </View>
            <Text variant="fact" tone="paper-ink" style={{ paddingTop: 14 }}>
              {[vehicle.make, vehicle.model, vehicle.year].filter(Boolean).join(' ')}
            </Text>
            <Text variant="scale" tone="paper-ink2" style={{ fontSize: 15, lineHeight: 21 }}>
              {`${odo.exact ? '' : `${t('logbook.guess')} `}${formatKm(odo.km)} km, ${longDate(today())}`}
            </Text>
            {services.slice(0, SHOWN).map((e) => {
              return (
                <View key={e.id}>
                  <Dashes />
                  <PaperLine title={longDate(dateOf(e.at))} value={distance(e)} />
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
          {services.length > SHOWN ? (
            <Text variant="support" tone="ink2" center style={{ paddingTop: 12 }}>
              {t('cost.latest', { shown: SHOWN, count: services.length })}
            </Text>
          ) : null}
        </View>
      )}
    </Screen>
  )
}
