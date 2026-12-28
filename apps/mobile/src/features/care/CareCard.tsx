import { type CareStatus, formatKm, SERVICE, type Vehicle } from '@kete/shared'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useWords } from '@/features/words'
import { shortDate } from '@/lib/dates'
import { Button, Card, type IconName, Progress, Row, Tag, Text, Tile } from '@/ui'
import { useMarkDone } from './useMarkDone'

const ICONS: Record<string, IconName> = {
  service: 'wrench-fill',
  engine_oil: 'drop-half-bottom-fill',
  oil_filter: 'funnel-fill',
  air_filter: 'wind-fill',
  cabin_filter: 'wind-fill',
  spark_plugs: 'lightning-fill',
  brake_fluid: 'drop-half-bottom-fill',
  coolant: 'drop-half-bottom-fill',
  transmission: 'gear-six-fill',
  tyres: 'tire-fill',
  tyre_rotation: 'tire-fill',
  tyre_front: 'tire-fill',
  tyre_rear: 'tire-fill',
  alignment: 'steering-wheel-fill',
  brake_pads: 'disc-fill',
  brake_pads_front: 'disc-fill',
  brake_pads_rear: 'disc-fill',
  battery: 'car-battery-fill',
  wipers: 'wiper-fill',
  aircon: 'fan-fill',
  timing_belt: 'engine-fill',
  drive_belt: 'engine-fill',
  fuel_filter: 'funnel-fill',
  hybrid_filter: 'funnel-fill',
  ev_coolant: 'battery-charging-fill',
  gear_oil: 'gear-six-fill',
  ev_gear_oil: 'gear-six-fill',
  chain_lube: 'link-bold',
  chain_set: 'link-bold',
  cvt_belt: 'gear-six-fill',
  valves: 'engine-fill',
}
export const jobIcon = (item: string): IconName => ICONS[item] ?? 'wrench-fill'

/** Jobs done in a minute at home, which deserve a button and not a form. */
export const isQuick = (item: string) => item === 'chain_lube'

/** One thing that is coming up, with how far along it is. */
export function CareCard({
  status,
  vehicle,
  onPress,
}: {
  status: CareStatus
  vehicle: Vehicle
  onPress: () => void
}) {
  const { t } = useTranslation()
  const words = useWords()
  const markDone = useMarkDone()
  const { reminder } = status
  const quick = isQuick(reminder.item)
  const late = status.urgency === 'overdue'
  return (
    <Card
      className="gap-1 pt-2.5 pb-4"
      onPress={onPress}
      label={`${words.care(status)}, ${words.careDetail(status)}`}
    >
      <Row
        start={<Tile group="care" icon={jobIcon(reminder.item)} />}
        title={words.care(status)}
        titleLines={2}
        detail={words.careDetail(status)}
        end={
          quick ? (
            <Button
              size="sm"
              title={t('care.done')}
              onPress={() => markDone(vehicle, reminder.item)}
            />
          ) : status.urgency === 'later' ? null : (
            <Tag light={late ? 'red' : 'amber'} title={words.careLeft(status)} />
          )
        }
      />
      <Progress value={status.progress} height={24} />
      {status.dueKm !== null && status.last.km !== null && reminder.item === SERVICE ? (
        <View className="flex-row justify-between pt-1.5">
          <Text variant="scale" tone="ink2">
            {t('km', { km: formatKm(status.last.km) })}
          </Text>
          <Text variant="scale" tone="ink2">
            {t('km', { km: formatKm(status.dueKm) })}
          </Text>
        </View>
      ) : null}
    </Card>
  )
}

/** The same thing as one line, for the ones that can wait. */
export function CareLine({ status, onPress }: { status: CareStatus; onPress: () => void }) {
  const words = useWords()
  const { t } = useTranslation()
  return (
    <View className="py-1">
      <Row
        title={words.care(status)}
        end={
          <Text variant="support" tone="ink2">
            {status.daysLeft <= 0
              ? t('care.dueNow')
              : status.kmLeft !== null
                ? t('care.left', { left: words.careLeft(status) })
                : shortDate(status.expectedOn)}
          </Text>
        }
        onPress={onPress}
      />
      <View className="pb-3">
        <Progress value={status.progress} height={18} />
      </View>
    </View>
  )
}
