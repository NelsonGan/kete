import type { Vehicle } from '@kete/shared'
import { useKeepAwake } from 'expo-keep-awake'
import * as Linking from 'expo-linking'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Platform, useWindowDimensions, View } from 'react-native'
import { useReference } from '@/data'
import { PaperPage } from '@/features/papers/PaperView'
import { PAPER_LOOK, usePapers } from '@/features/papers/papers'
import { useThisVehicle } from '@/features/useThisVehicle'
import { longDate, today } from '@/lib/dates'
import { Button, Num, Plate, Press, Screen, Tag, Text, TopBar } from '@/ui'

export default function RoadblockRoute() {
  const vehicle = useThisVehicle()
  return vehicle ? <Roadblock vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

/** Held out of a window at night: big, plain, and the screen does not go to sleep. */
function Roadblock({ vehicle }: { vehicle: Vehicle }) {
  useKeepAwake()
  const { t } = useTranslation()
  const router = useRouter()
  const window = useWindowDimensions()
  const { reference } = useReference()
  const { main, driver } = usePapers(vehicle)
  const papers = main.filter((p) => p.type === 'road_tax' || p.type === 'licence').reverse()
  return (
    <Screen bar={<TopBar close />}>
      <View className="items-center py-2">
        <Plate plate={vehicle.plate} ev={vehicle.ev_plate} size="xl" align="center" />
      </View>
      {papers.map((paper) => {
        const good = paper.until !== null && paper.until >= today()
        const look = PAPER_LOOK[paper.type]
        return (
          <View key={paper.type} className="gap-3">
            <View className="gap-2 rounded-[30px] p-5" style={{ backgroundColor: look.background }}>
              <Text variant="label" color={look.ink}>
                {t(`glovebox.types.${paper.type}`)}
              </Text>
              <Num
                variant="heading"
                color={look.ink}
                value={paper.until ? longDate(paper.until) : '–'}
              />
              {paper.type === 'licence' && driver ? (
                <Text color={look.ink}>{driver.name}</Text>
              ) : null}
              {paper.until ? (
                <Tag
                  light={good ? 'green' : 'red'}
                  title={t(good ? 'glovebox.until' : 'glovebox.expired', {
                    date: longDate(paper.until),
                  })}
                />
              ) : null}
            </View>
            {paper.document?.media.length ? (
              paper.document.media.map((id) => (
                <PaperPage
                  key={id}
                  garage={vehicle.garage_id}
                  id={id}
                  height={window.width * 0.72}
                />
              ))
            ) : (
              <Press
                onPress={() =>
                  router.push({
                    pathname: '/glovebox/new',
                    params: { vehicle: vehicle.id, type: paper.type },
                  })
                }
                className="items-center rounded-card bg-card p-5"
              >
                <Text variant="small">{t('glovebox.noPhoto')}</Text>
              </Press>
            )}
          </View>
        )
      })}
      <Button
        look="quiet"
        size="md"
        icon="arrow-up-right-bold"
        title="MyJPJ"
        onPress={() =>
          void Linking.openURL(
            Platform.OS === 'ios' ? reference.links.myJpjIos : reference.links.myJpjAndroid,
          )
        }
      />
      <Text variant="caption" tone="ink3" center>
        {t('glovebox.official')}
      </Text>
    </Screen>
  )
}
