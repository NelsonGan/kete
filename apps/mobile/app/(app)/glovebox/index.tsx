import type { Vehicle } from '@kete/shared'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { PAPER_LOOK, type Paper, usePapers } from '@/features/papers/papers'
import { useThisVehicle } from '@/features/useThisVehicle'
import { shortDate, today } from '@/lib/dates'
import { Button, Card, Icon, Press, Row, Rows, Screen, Section, Text, Tile, TopBar } from '@/ui'

export default function GloveboxRoute() {
  const vehicle = useThisVehicle()
  return vehicle ? <Glovebox vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

function Glovebox({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const { main, others, receipts } = usePapers(vehicle)
  const warranties = others.filter((d) => d.type === 'warranty')
  const rest = others.filter((d) => d.type !== 'warranty')
  const open = (paper: Paper) =>
    router.push(
      paper.document
        ? { pathname: '/glovebox/[id]', params: { id: paper.document.id } }
        : { pathname: '/glovebox/new', params: { vehicle: vehicle.id, type: paper.type } },
    )
  return (
    <Screen
      bar={
        <TopBar
          title={t('glovebox.title')}
          action={{
            icon: 'plus-bold',
            label: t('glovebox.add'),
            onPress: () =>
              router.push({ pathname: '/glovebox/new', params: { vehicle: vehicle.id } }),
          }}
        />
      }
    >
      <Text variant="title" accessibilityRole="header" style={{ paddingTop: 4, paddingBottom: 10 }}>
        {t('glovebox.heading')}
      </Text>
      <View>
        {main.map((paper, i) => (
          <Sheet
            key={paper.type}
            paper={paper}
            index={i}
            last={i === main.length - 1}
            onPress={() => open(paper)}
          />
        ))}
        <View
          className="gap-3 rounded-[34px] p-5"
          style={{ marginTop: -34, backgroundColor: '#1B1F25' }}
        >
          <View className="flex-row items-center gap-3">
            <View className="flex-1">
              <Text variant="fact" color="#FFFFFF">
                {t('glovebox.roadblock')}
              </Text>
              <Text variant="support" color="rgba(255,255,255,0.72)">
                {t('glovebox.roadblockDetail')}
              </Text>
            </View>
            <Button
              look="yellow"
              size="md"
              title={t('glovebox.show')}
              onPress={() =>
                router.push({ pathname: '/glovebox/roadblock', params: { vehicle: vehicle.id } })
              }
            />
          </View>
          <View className="flex-row gap-2.5">
            <Pocket
              icon="receipt-fill"
              title={t('glovebox.receipts', { count: receipts.length })}
              onPress={() => router.push('/logbook')}
            />
            <Pocket
              icon="certificate-fill"
              title={t('glovebox.warranties', { count: warranties.length })}
              onPress={() =>
                router.push(
                  warranties[0]
                    ? { pathname: '/glovebox/[id]', params: { id: warranties[0].id } }
                    : {
                        pathname: '/glovebox/new',
                        params: { vehicle: vehicle.id, type: 'warranty' },
                      },
                )
              }
            />
          </View>
        </View>
      </View>
      {rest.length || warranties.length > 1 ? (
        <Section title={t('glovebox.types.other')}>
          <Card className="py-1">
            <Rows>
              {[...rest, ...warranties].map((d) => (
                <Row
                  key={d.id}
                  start={<Tile icon={PAPER_LOOK[d.type].icon} />}
                  title={d.title ?? t(`glovebox.types.${d.type}`)}
                  detail={d.until ? t('glovebox.until', { date: shortDate(d.until) }) : null}
                  chevron
                  onPress={() => router.push({ pathname: '/glovebox/[id]', params: { id: d.id } })}
                />
              ))}
            </Rows>
          </Card>
        </Section>
      ) : null}
    </Screen>
  )
}

/** One paper in the stack, each lying a little crooked on the one before. */
function Sheet({
  paper,
  index,
  last,
  onPress,
}: {
  paper: Paper
  index: number
  last: boolean
  onPress: () => void
}) {
  const { t } = useTranslation()
  const look = PAPER_LOOK[paper.type]
  const gone = paper.until !== null && paper.until < today()
  const detail = paper.until
    ? t(gone ? 'glovebox.expired' : 'glovebox.until', { date: shortDate(paper.until) })
    : paper.document
      ? (paper.document.title ?? t('glovebox.noExpiry'))
      : t('glovebox.noPhoto')
  const tilt = [-1.6, 1.3, -0.9, 0.6][index] ?? 0
  return (
    <Press
      onPress={onPress}
      accessibilityLabel={`${t(`glovebox.types.${paper.type}`)}, ${detail}`}
      className="flex-row items-start gap-3.5 rounded-[28px] px-5 pt-5"
      style={{
        height: last ? 148 : 112,
        marginTop: index === 0 ? 0 : -30,
        marginHorizontal: Math.max(0, 14 - index * 5),
        backgroundColor: look.background,
        transform: [{ rotate: `${tilt}deg` }],
        shadowColor: '#15181D',
        shadowOpacity: 0.14,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: -3 },
      }}
    >
      <Icon name={look.icon} size={27} color={look.ink} />
      <View className="flex-1">
        <Text variant="label" color={look.ink}>
          {t(`glovebox.types.${paper.type}`)}
        </Text>
        <Text variant="support" color={look.ink} style={{ opacity: 0.8 }} numberOfLines={1}>
          {detail}
        </Text>
      </View>
      {gone ? <Icon name="warning-octagon-fill" size={22} color={look.ink} /> : null}
    </Press>
  )
}

function Pocket({
  icon,
  title,
  onPress,
}: {
  icon: 'receipt-fill' | 'certificate-fill'
  title: string
  onPress: () => void
}) {
  return (
    <Press
      onPress={onPress}
      accessibilityLabel={title}
      className="h-14 flex-1 flex-row items-center justify-center gap-2 rounded-full px-3"
      style={{ backgroundColor: 'rgba(255,255,255,0.1)' }}
    >
      <Icon name={icon} size={20} color="#FFFFFF" />
      <Text variant="small" color="#FFFFFF" numberOfLines={1} style={{ flexShrink: 1 }}>
        {title}
      </Text>
    </Press>
  )
}
