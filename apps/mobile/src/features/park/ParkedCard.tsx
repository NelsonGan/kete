import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useNow } from '@/data/summary'
import { Card, Row, Tag, Tile } from '@/ui'
import { useSpot, WARN_MINUTES } from './spot'
import { useSpan } from './useSpan'

/** On the dash only while this vehicle is parked somewhere. */
export function ParkedCard({ vehicleId }: { vehicleId: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const span = useSpan()
  const spot = useSpot()
  const now = Math.max(useNow(), spot?.at ?? 0)
  if (spot?.vehicleId !== vehicleId) return null
  const left = spot.until === null ? null : spot.until - Date.now()
  return (
    <Card className="py-1.5" onPress={() => router.push('/park')} label={t('park.title')}>
      <Row
        start={<Tile group="toll" />}
        title={spot.where ?? t('park.title')}
        detail={
          now - spot.at < 60_000
            ? t('park.justNow')
            : t('park.parked', { time: span(Date.now() - spot.at) })
        }
        end={
          left === null ? null : (
            <Tag
              light={left <= 0 ? 'red' : left <= WARN_MINUTES * 60_000 ? 'amber' : 'green'}
              icon="clock-fill"
              title={span(Math.abs(left))}
            />
          )
        }
      />
    </Card>
  )
}
