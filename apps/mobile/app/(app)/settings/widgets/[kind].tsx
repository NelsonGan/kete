import {
  FACES,
  GRADES,
  lockedWidgets,
  type Vehicle,
  WIDGET_ACTIONS,
  WIDGET_BUTTONS,
  WIDGETS,
  type WidgetAction,
  type WidgetGround,
  type WidgetKind,
  type WidgetPrefs,
  widgetShows,
  widgetTurn,
} from '@kete/shared'
import { getWidgetsModule } from '@modules/kete-widgets'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Platform, useWindowDimensions, View } from 'react-native'
import { useCurrentVehicle, useVehicles } from '@/data'
import { WidgetPreview, type WidgetSize, widgetSizes } from '@/features/widgets/Preview'
import { setWidget, useWidgetPrefs } from '@/features/widgets/prefs'
import { useWidgetDocument, useWidgetsPro } from '@/features/widgets/useWidgets'
import { useWords } from '@/features/words'
import { reportError } from '@/lib/errors'
import { proScreen } from '@/lib/pro'
import { faceSwatch, INK, useTheme } from '@/theme'
import {
  Button,
  Card,
  Chip,
  ChipWrap,
  MAX_WIDTH,
  Notice,
  Screen,
  Section,
  Segmented,
  SpinArt,
  Swatch,
  Swatches,
  TopBar,
} from '@/ui'
import { useCar } from '@/ui/car/library'

export default function WidgetRoute() {
  const { kind } = useLocalSearchParams<{ kind: string }>()
  const known = WIDGETS.find((k) => k === kind)
  return known ? <WidgetPage kind={known} /> : <Screen bar={<TopBar />} />
}

/** One widget: what it looks like now, everything about it that can be changed, and how to add it. */
function WidgetPage({ kind }: { kind: WidgetKind }) {
  const { t } = useTranslation()
  const router = useRouter()
  const window = useWindowDimensions()
  const { color } = useTheme()
  const words = useWords()
  const vehicles = useVehicles()
  const [current] = useCurrentVehicle()
  const prefs = useWidgetPrefs()
  const make = useWidgetDocument()
  const made = useMemo(() => make(true), [make])
  const locked = lockedWidgets(useWidgetsPro()).includes(kind)
  const sizes = widgetSizes(kind)
  const [size, setSize] = useState<WidgetSize>(sizes.at(kind === 'month' ? 1 : -1) ?? 'medium')
  const canPin = useMemo(() => getWidgetsModule()?.canPin() ?? false, [])

  const look = prefs[kind]
  const vehicle = vehicles.find((v) => v.id === look.vehicle) ?? current
  const column = Math.min(window.width, MAX_WIDTH) - 40
  const paint = (ground: WidgetGround) => setWidget(kind, { ground })
  const face = vehicle?.face ?? 'kuning'
  const pin = () =>
    getWidgetsModule()
      ?.pin(kind)
      .catch((error) => reportError(error, { where: 'pin widget', kind }))
  return (
    <Screen
      bar={<TopBar title={t(`widgets.names.${kind}`)} />}
      className="gap-5"
      footer={
        locked ? (
          <Button
            look="yellow"
            icon="lock-simple-fill"
            title={t('widgets.pro')}
            onPress={() => router.push(proScreen('widgets'))}
          />
        ) : canPin ? (
          <Button icon="plus-bold" title={t('widgets.add')} onPress={() => void pin()} />
        ) : undefined
      }
    >
      {sizes.length > 1 ? (
        <Segmented
          value={size}
          onChange={setSize}
          options={sizes.map((s) => ({ value: s, title: t(`widgets.sizes.${s}`) }))}
        />
      ) : null}
      <View className="items-center">
        <WidgetPreview
          kind={kind}
          size={size}
          made={made}
          width={size === 'small' ? (column * 170) / 364 : column}
        />
      </View>
      {kind === 'car' && vehicle ? (
        <Turn key={vehicle.id} vehicle={vehicle} turn={prefs.car.turn} width={column - 60} />
      ) : null}
      <Shows kind={kind} prefs={prefs} electric={vehicle?.power === 'ev'} />
      <Section title={t('widgets.color')}>
        <Swatches>
          <Swatch
            color={color.card}
            label={t('widgets.grounds.card')}
            on={look.ground === 'card'}
            onPress={() => paint('card')}
          />
          <Swatch
            color={faceSwatch(face)}
            icon={{
              name: 'car-profile-fill',
              color: face === 'kuning' || face === 'perak' ? INK : '#FFFFFF',
            }}
            label={t('widgets.grounds.vehicle')}
            on={look.ground === 'vehicle'}
            onPress={() => paint('vehicle')}
          />
          {FACES.map((f) => (
            <Swatch
              key={f}
              color={faceSwatch(f)}
              label={t(`vehicle.faces.${f}`)}
              on={look.ground === f}
              onPress={() => paint(f)}
            />
          ))}
        </Swatches>
      </Section>
      {vehicles.length > 1 ? (
        <Section title={t('widgets.vehicle')}>
          <ChipWrap>
            <Chip
              title={t('widgets.showing')}
              on={!vehicles.some((v) => v.id === look.vehicle)}
              onPress={() => setWidget(kind, { vehicle: null })}
            />
            {vehicles.map((v) => (
              <Chip
                key={v.id}
                title={`${words.vehicle(v)}, ${v.plate}`}
                on={v.id === look.vehicle}
                onPress={() => setWidget(kind, { vehicle: v.id })}
              />
            ))}
          </ChipWrap>
        </Section>
      ) : null}
      {!locked && Platform.OS === 'ios' ? (
        <Notice icon="squares-four-fill" title={t('widgets.how')} />
      ) : null}
    </Screen>
  )
}

/** Its own drawing to turn. The widget shows whichever side it is left on. */
function Turn({ vehicle, turn, width }: { vehicle: Vehicle; turn: number; width: number }) {
  const { t } = useTranslation()
  const { scheme } = useTheme()
  // Where it started. What it is turned to comes from the drawing, and must not go back to it.
  const [from] = useState(turn)
  // Only a vehicle with a drawing of its own has another side to it.
  if (!useCar(vehicle.look, vehicle.body)) return null
  return (
    <Section title={t('widgets.turn')}>
      <Card className="items-center">
        <SpinArt
          vehicle={vehicle}
          width={width}
          dark={scheme === 'dark'}
          turn={from}
          onTurn={(degrees) => setWidget('car', { turn: widgetTurn(degrees) })}
        />
      </Card>
    </Section>
  )
}

/** The one choice each widget has of its own. */
function Shows({
  kind,
  prefs,
  electric,
}: {
  kind: WidgetKind
  prefs: WidgetPrefs
  electric: boolean
}) {
  const { t } = useTranslation()
  if (kind === 'parked') return null
  if (kind === 'log') return <Buttons chosen={prefs.log.actions} electric={electric} />
  if (kind === 'prices')
    return (
      <Section title={t('widgets.grade')}>
        <ChipWrap>
          {(['own', ...GRADES] as const).map((grade) => (
            <Chip
              key={grade}
              title={grade === 'own' ? t('widgets.own') : t(`grades.${grade}`)}
              on={prefs.prices.grade === grade}
              onPress={() => setWidget('prices', { grade })}
            />
          ))}
        </ChipWrap>
      </Section>
    )
  const options: { show: string; title: string }[] = {
    dial: widgetShows.dial.map((show) => ({ show, title: t(`widgets.dial.${show}`) })),
    next: widgetShows.next.map((show) => ({ show, title: t(`widgets.next.${show}`) })),
    month: widgetShows.month.map((show) => ({ show, title: t(`widgets.month.${show}`) })),
    car: widgetShows.car.map((show) => ({ show, title: t(`widgets.car.${show}`) })),
    tank: widgetShows.tank.map((show) => ({ show, title: t(`widgets.tank.${show}`) })),
    odometer: widgetShows.odometer.map((show) => ({ show, title: t(`widgets.odometer.${show}`) })),
  }[kind]
  return (
    <Section title={t('widgets.shows')}>
      <ChipWrap>
        {options.map(({ show, title }) => (
          <Chip
            key={show}
            title={title}
            on={prefs[kind].show === show}
            onPress={() => setWidget(kind, { show } as Partial<WidgetPrefs[typeof kind]>)}
          />
        ))}
      </ChipWrap>
    </Section>
  )
}

/** Four of them, always: choosing another lets go of the one that was chosen first. */
function Buttons({ chosen, electric }: { chosen: WidgetAction[]; electric: boolean }) {
  const { t } = useTranslation()
  const [order, setOrder] = useState(chosen)
  const toggle = (action: WidgetAction) => {
    if (order.includes(action)) return
    const next = [...order, action].slice(-WIDGET_BUTTONS)
    setOrder(next)
    setWidget('log', { actions: WIDGET_ACTIONS.filter((a) => next.includes(a)) })
  }
  return (
    <Section title={t('widgets.pick', { n: WIDGET_BUTTONS })}>
      <ChipWrap>
        {WIDGET_ACTIONS.map((action) => (
          <Chip
            key={action}
            title={t(`widgets.actions.${action === 'fuel' && electric ? 'charge' : action}`)}
            on={order.includes(action)}
            ticked
            onPress={() => toggle(action)}
          />
        ))}
      </ChipWrap>
    </Section>
  )
}
