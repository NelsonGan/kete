import {
  BIKE_CARRIERS,
  CARRIERS,
  type Custom,
  customise,
  customKey,
  FINISHES,
  PAINTS,
  SPOILERS,
  STANCES,
  STRIPES,
  TINTS,
  type Vehicle,
  WHEELS,
} from '@kete/shared'
import type { TFunction } from 'i18next'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '@/theme'
import {
  Button,
  Chip,
  ChipScroll,
  Column,
  FacePanel,
  MAX_WIDTH,
  PictureTile,
  RoundButton,
  Section,
  SpinArt,
  TileGrid,
  TopBar,
  useStatusBar,
} from '@/ui'
import type { Shot } from '@/ui/car/CarView'
import { fits } from '@/ui/car/custom'
import { useCar, useTrials } from '@/ui/car/library'
import { forgetTrials } from '@/ui/car/snapshot'
import { Colours } from '../Colours'
import {
  against,
  BIKE_LOOKS,
  BRAKE_COLOURS,
  LOOKS,
  lookOf,
  only,
  PART_ICONS,
  type Part,
  partsOf,
  RIM_COLOURS,
  ROOF_COLOURS,
  STRIPE_COLOURS,
  shotOf,
  shuffle,
} from './choices'

type Coat = Pick<Vehicle, 'paint' | 'custom'>
type Change = { [K in keyof Custom]?: string | null }
interface Choice {
  key: string
  title: string
  custom: Custom | null
  shot: Shot
  /** What pressing it again goes back to, for one that comes off by itself. */
  off?: Custom | null
}

/**
 * Where an owner changes how their vehicle looks. It stays on its stage, seen from
 * where the change shows best, and every choice is a picture of it with that on.
 */
export function Studio({ vehicle, onSave }: { vehicle: Vehicle; onSave: (coat: Coat) => void }) {
  const { t } = useTranslation()
  const { scheme, face } = useTheme()
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  useStatusBar(!face(vehicle.face).bright)
  const [history, setHistory] = useState<Coat[]>([
    { paint: vehicle.paint, custom: vehicle.custom ?? null },
  ])
  const coat = history.at(-1) as Coat
  const { paint, custom } = coat
  const car = useCar(vehicle.look, vehicle.body)
  const [part, setPart] = useState<Part>('looks')
  const [word, setWord] = useState<string>()
  useEffect(() => forgetTrials, [])

  const put = (next: Coat) => {
    if (next.paint === paint && customKey(next.custom) === customKey(custom)) return
    setHistory((h) => [...h.slice(-40), next])
  }
  const change = (next: Change) => put({ paint, custom: customise(custom, next) })

  const model = car?.model
  const shot = useMemo(() => (model ? shotOf(part, model, word) : null), [part, model, word])
  const choices = useMemo(
    () => (model ? choicesOf(part, { ...vehicle, paint, custom }, t, model) : []),
    [part, vehicle, paint, custom, t, model],
  )
  const pictures = useTrials(
    car,
    vehicle.look ?? vehicle.body,
    useMemo(
      () => choices.map((c) => ({ coat: { paint, custom: c.custom }, shot: c.shot })),
      [choices, paint],
    ),
  )
  const width = Math.min(window.width, MAX_WIDTH)
  const stage = Math.round(Math.min(width * 0.64, window.height * 0.34))
  const parts = car ? partsOf(vehicle.kind) : (['paint'] as const)
  const shown = car ? part : 'paint'
  const now = customKey(custom)
  const saved = history[0] as Coat
  const same = saved.paint === paint && customKey(saved.custom) === now

  return (
    <View className="flex-1 bg-canvas">
      <FacePanel face={vehicle.face} className="overflow-hidden rounded-b-panel">
        <Column className="px-[18px]">
          <View style={{ height: insets.top + 4 }} />
          <TopBar
            title={t('studio.title')}
            close
            action={
              history.length > 1
                ? {
                    icon: 'arrow-counter-clockwise-bold',
                    label: t('undo'),
                    onPress: () => setHistory((h) => h.slice(0, -1)),
                  }
                : null
            }
          />
        </Column>
        <View className="items-center pb-3" style={{ height: stage + 12 }}>
          <SpinArt
            vehicle={{ ...vehicle, ...coat }}
            width={width}
            height={stage}
            dark={scheme === 'dark'}
            shot={shot}
          />
        </View>
      </FacePanel>
      <Column className="px-gutter pt-3.5 pb-1">
        <ChipScroll at={parts.indexOf(shown as never)}>
          {parts.map((p) => (
            <Chip
              key={p}
              title={t(`studio.parts.${p}`)}
              icon={PART_ICONS[p]}
              on={p === shown}
              onPress={() => {
                setPart(p)
                setWord(p === 'stripes' ? custom?.stripe : undefined)
              }}
            />
          ))}
        </ChipScroll>
      </Column>
      <ScrollView
        key={shown}
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <Column className="gap-4 px-gutter pt-2.5">
          {shown === 'paint' ? (
            <Section title={t('vehicle.paint')}>
              <Colours
                colours={PAINTS}
                value={paint}
                onChange={(hex) => hex && put({ paint: hex, custom })}
              />
            </Section>
          ) : null}
          {choices.length ? (
            <TileGrid>
              {choices.map((choice, i) => (
                <PictureTile
                  key={choice.key}
                  title={choice.title}
                  picture={pictures[i] ?? null}
                  on={customKey(choice.custom) === now}
                  onPress={() => {
                    setWord(choice.key)
                    const off = choice.off !== undefined && customKey(choice.custom) === now
                    put({ paint, custom: (off ? choice.off : choice.custom) ?? null })
                  }}
                />
              ))}
            </TileGrid>
          ) : null}
          {shown === 'wheels' ? (
            <>
              <Section title={t('studio.rim')}>
                <Colours
                  colours={RIM_COLOURS}
                  value={custom?.rim ?? null}
                  original
                  onChange={(rim) => change({ rim })}
                />
              </Section>
              {vehicle.kind === 'car' ? (
                <Section title={t('studio.brake')}>
                  <Colours
                    colours={BRAKE_COLOURS}
                    value={custom?.brake ?? null}
                    original
                    onChange={(brake) => change({ brake })}
                  />
                </Section>
              ) : null}
            </>
          ) : null}
          {shown === 'roof' ? (
            <Colours
              colours={ROOF_COLOURS}
              value={custom?.roof ?? null}
              original
              onChange={(roof) => change({ roof })}
            />
          ) : null}
          {shown === 'stripes' && custom?.stripe ? (
            <Section title={t('studio.stripeColour')}>
              <Colours
                colours={STRIPE_COLOURS}
                value={custom.stripe_paint ?? null}
                onChange={(stripe_paint) => change({ stripe_paint })}
              />
            </Section>
          ) : null}
        </Column>
      </ScrollView>
      <View className="pt-2.5" style={{ paddingBottom: Math.max(16, insets.bottom + 4) }}>
        <Column className="flex-row items-center gap-2.5 px-gutter">
          {car ? (
            <RoundButton
              icon="shuffle-fill"
              label={t('studio.shuffle')}
              size={58}
              onPress={() => {
                setPart('looks')
                put({
                  paint,
                  custom: only(shuffle({ ...vehicle, paint }), (w) => fits(car.model, w)),
                })
              }}
            />
          ) : null}
          <Button
            className="flex-1"
            title={t('save')}
            disabled={same}
            onPress={() => onSave(coat)}
          />
        </Column>
      </View>
    </View>
  )
}

/** The tiles of one part, the vehicle without it first. */
function choicesOf(
  part: Part,
  vehicle: Vehicle,
  t: TFunction,
  model: NonNullable<ReturnType<typeof useCar>>['model'],
): Choice[] {
  const { custom, paint, kind } = vehicle
  const fit = (word: string) => fits(model, word)
  const original = { key: 'original', title: t('studio.original') }
  const list = <W extends string>(
    words: readonly W[],
    title: (word: W) => string,
    change: (word: W | null) => Change,
    first = shotOf(part, model),
  ): Choice[] => [
    { ...original, custom: customise(custom, change(null)), shot: first },
    ...words.map((word) => ({
      key: word,
      title: title(word),
      custom: customise(custom, change(word)),
      shot: shotOf(part, model, word),
    })),
  ]
  switch (part) {
    case 'looks':
      return [
        { ...original, custom: null, shot: shotOf(part, model) },
        ...(kind === 'car' ? LOOKS : BIKE_LOOKS).map((look) => ({
          key: look,
          title: t(`studio.looks.${look}`),
          custom: customise(null, only(lookOf(look, vehicle), fit)),
          shot: shotOf(part, model),
        })),
      ]
    case 'paint':
      return list(
        FINISHES,
        (w) => t(`studio.finishes.${w}`),
        (finish) => ({ finish }),
      ).map((c) => (c.key === 'original' ? { ...c, title: t('studio.finishes.gloss') } : c))
    case 'wheels':
      return kind === 'car'
        ? list(
            WHEELS,
            (w) => t(`studio.wheels.${w}`),
            (wheel) => ({ wheel }),
          )
        : []
    case 'stripes':
      return list(
        STRIPES,
        (w) => t(`studio.stripes.${w}`),
        (stripe) => ({
          stripe,
          stripe_paint: stripe ? (custom?.stripe_paint ?? against(paint)) : null,
        }),
      )
    case 'tint':
      return list(
        TINTS,
        (w) => t(`studio.tints.${w}`),
        (tint) => ({ tint }),
      )
    case 'stance':
      return list(
        STANCES,
        (w) => t(`studio.stances.${w}`),
        (stance) => ({ stance }),
      )
    case 'extras': {
      const carriers = (kind === 'car' ? CARRIERS : BIKE_CARRIERS).filter(fit)
      const spoilers = kind === 'car' ? SPOILERS.filter(fit) : []
      // One of each kind can be on at once, so each comes off by itself.
      const toggled = (key: 'spoiler' | 'carrier', word: string): Choice => ({
        key: word,
        title: t(`studio.extras.${word as 'lip'}`),
        custom: customise(custom, { [key]: word }),
        off: customise(custom, { [key]: null }),
        shot: shotOf(part, model, word),
      })
      return [
        {
          ...original,
          custom: customise(custom, { spoiler: null, carrier: null }),
          shot: shotOf(part, model),
        },
        ...spoilers.map((w) => toggled('spoiler', w)),
        ...carriers.map((w) => toggled('carrier', w)),
      ]
    }
    default:
      return []
  }
}
