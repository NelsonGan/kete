import { type Body, PAINTS, type Paint, SHAPES, type Vehicle } from '@kete/shared'
import { Image } from 'expo-image'
import { useCallback, useState } from 'react'
import { View } from 'react-native'
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg'
import { CarView, type Shot } from './car/CarView'
import { stance } from './car/custom'
import { useCar, useCarPicture, useCarThumb } from './car/library'
import { foamArt, vehicleArt, vehicleSizes } from './vehicles.generated'

const rgb = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
const NAMED = (Object.entries(PAINTS) as [Paint, string][]).map(([name, hex]) => ({
  name,
  rgb: rgb(hex),
}))

/** The shape drawings come in ten paints, so any other colour borrows the nearest. */
export function nearestPaint(hex: string): Paint {
  const want = rgb(hex)
  let best = NAMED[0] as (typeof NAMED)[number]
  let least = Number.POSITIVE_INFINITY
  for (const paint of NAMED) {
    const away = paint.rgb.reduce((sum, c, i) => sum + (c - (want[i] ?? 0)) ** 2, 0)
    if (away < least) {
      least = away
      best = paint
    }
  }
  return best.name
}

const aspectOf = (body: Body) => {
  const size = vehicleSizes[SHAPES[body]]
  return size.width / size.height
}

/** A soft shadow under the tyres, wide and flat, so the vehicle is parked and not floating. */
function Shadow({ width, dark }: { width: number; dark?: boolean }) {
  const height = width * 0.055
  return (
    <Svg width={width} height={height} style={{ marginTop: -height * 0.55 }}>
      <Defs>
        <RadialGradient id="shadow" cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor="#0A0C10" stopOpacity={dark ? 0.6 : 0.42} />
          <Stop offset="1" stopColor="#0A0C10" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Ellipse cx={width / 2} cy={height / 2} rx={width / 2} ry={height / 2} fill="url(#shadow)" />
    </Svg>
  )
}

/** What it takes to draw somebody's vehicle. */
type Drawn = Pick<Vehicle, 'body' | 'paint'> &
  Partial<Pick<Vehicle, 'look' | 'plate' | 'ev_plate' | 'custom'>>

/**
 * The driver's own vehicle, side on and facing right: the drawing of its own
 * model in its own paint, or of its shape until there is one.
 */
export function VehicleArt({
  vehicle,
  width,
  shadow = true,
  foam,
  dark,
}: {
  vehicle: Drawn
  width: number
  shadow?: boolean
  /** In snow foam, for the wash screen. */
  foam?: boolean
  dark?: boolean
}) {
  const own = useCarPicture(
    foam ? null : vehicle.look,
    vehicle.paint,
    foam ? null : vehicle.body,
    vehicle.custom,
  )
  const aspect = foam ? 900 / 417 : (own?.aspect ?? aspectOf(vehicle.body))
  const drawing = foam ? foamArt : vehicleArt[SHAPES[vehicle.body]][nearestPaint(vehicle.paint)]
  return (
    <View
      style={{ width }}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Image
        source={own ? { uri: own.uri } : drawing}
        style={{ width, height: width / aspect }}
        contentFit="contain"
        contentPosition="bottom"
        transition={0}
      />
      {/* The 3D drawing brings its own shadow. */}
      {shadow && !own ? <Shadow width={width} dark={dark} /> : null}
    </View>
  )
}

/**
 * The same vehicle, but it turns when it is dragged. Falls back to the still one
 * for a model that has not been drawn or fetched yet.
 */
export function SpinArt(props: {
  vehicle: Drawn
  width: number
  dark?: boolean
  /** Where it starts, and where it was left, in degrees. */
  turn?: number
  onTurn?: (degrees: number) => void
  /** Where to look at it from, moving there when it changes. */
  shot?: Shot | null
  /** For a stage of one size, whatever the vehicle and its parts take. */
  height?: number
}) {
  const { vehicle, width, turn, onTurn, shot } = props
  const car = useCar(vehicle.look, vehicle.body)
  const [ready, setReady] = useState(false)
  const show = useCallback(() => setReady(true), [])
  const [failed, setFailed] = useState(false)
  if (!car || failed)
    return props.height ? (
      <View style={{ width, height: props.height, justifyContent: 'flex-end' }}>
        <VehicleArt {...props} />
      </View>
    ) : (
      <VehicleArt {...props} />
    )
  const { model } = car
  const size = stance(model, vehicle.custom)
  const height = props.height ?? Math.ceil((width * size.height) / size.length / 0.94)
  return (
    <View style={{ width, height }}>
      {/* It is side on. A stage that looks from elsewhere would show two vehicles. */}
      {ready || shot ? null : (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
          <VehicleArt {...props} />
        </View>
      )}
      <CarView
        key={car.version}
        model={model}
        paint={vehicle.paint}
        custom={vehicle.custom}
        plate={vehicle.plate ? { text: vehicle.plate, ev: vehicle.ev_plate } : null}
        onReady={show}
        onFail={() => setFailed(true)}
        turn={turn}
        onTurn={onTurn}
        shot={shot}
        style={{ width, height }}
      />
    </View>
  )
}

/**
 * A model somebody may pick from a list. The picture is a few KB and comes in the
 * model's commonest colour, so every row can show its own.
 */
export function ModelArt({
  look,
  body,
  paint,
  width,
}: {
  look: string
  body: Body
  paint: Paint
  width: number
}) {
  const uri = useCarThumb(look, body)
  const [missing, setMissing] = useState<string | null>(null)
  const shape = vehicleArt[SHAPES[body]][paint]
  return (
    <Image
      source={uri && uri !== missing ? { uri } : shape}
      placeholder={shape}
      placeholderContentFit="contain"
      recyclingKey={look}
      onError={() => setMissing(uri)}
      style={{ width, height: width / aspectOf(body) }}
      contentFit="contain"
      contentPosition="bottom"
      transition={0}
      accessible={false}
    />
  )
}

/** A car from above, for showing where on it each part is. */
export function CarFromAbove({ paint, height }: { paint: string; height: number }) {
  const size = vehicleSizes.top
  return (
    <Image
      source={vehicleArt.top[nearestPaint(paint)]}
      style={{ height, width: (height * size.width) / size.height }}
      contentFit="contain"
      transition={0}
    />
  )
}
