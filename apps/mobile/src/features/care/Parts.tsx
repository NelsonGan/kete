import type { CareStatus, Vehicle } from '@kete/shared'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { useWords } from '@/features/words'
import { INK, useTheme, YELLOW } from '@/theme'
import { CarFromAbove, Press, Text, useFace, VehicleArt } from '@/ui'

/**
 * Where each part sits, as shares of the drawing's width and height, and which
 * side its label goes. A car is seen from above, nose up. A motorcycle from its
 * side, with the labels over and under it.
 */
const ON_CAR: Record<string, { x: number; y: number; side: 'left' | 'right' }> = {
  service: { x: 0.5, y: 0.1, side: 'right' },
  engine_oil: { x: 0.5, y: 0.1, side: 'right' },
  battery: { x: 0.3, y: 0.15, side: 'left' },
  coolant: { x: 0.5, y: 0.08, side: 'left' },
  ev_coolant: { x: 0.5, y: 0.5, side: 'left' },
  cabin_filter: { x: 0.5, y: 0.35, side: 'right' },
  aircon: { x: 0.62, y: 0.33, side: 'right' },
  brake_fluid: { x: 0.7, y: 0.2, side: 'right' },
  brake_pads: { x: 0.07, y: 0.2, side: 'left' },
  tyres: { x: 0.93, y: 0.81, side: 'right' },
  tyre_rotation: { x: 0.93, y: 0.2, side: 'right' },
  alignment: { x: 0.07, y: 0.81, side: 'left' },
  wipers: { x: 0.42, y: 0.33, side: 'left' },
  transmission: { x: 0.5, y: 0.25, side: 'left' },
}
/** `up` is the height above the ground. Both are shares of the motorcycle's length. */
const ON_MOTO: Record<string, { x: number; up: number; row: 'top' | 'bottom' }> = {
  chain_lube: { x: 0.34, up: 0.14, row: 'top' },
  chain_set: { x: 0.34, up: 0.14, row: 'top' },
  engine_oil: { x: 0.51, up: 0.16, row: 'top' },
  gear_oil: { x: 0.25, up: 0.16, row: 'bottom' },
  cvt_belt: { x: 0.36, up: 0.15, row: 'bottom' },
  battery: { x: 0.42, up: 0.33, row: 'bottom' },
  brake_pads_front: { x: 0.8, up: 0.15, row: 'top' },
  tyre_front: { x: 0.96, up: 0.15, row: 'bottom' },
  tyre_rear: { x: 0.07, up: 0.15, row: 'bottom' },
  brake_pads_rear: { x: 0.2, up: 0.16, row: 'bottom' },
}
const GAP = 58

/** The parts being watched, where they are on the vehicle. Yellow is due, black can wait. */
export function Parts({
  vehicle,
  care,
  onPick,
}: {
  vehicle: Vehicle
  care: readonly CareStatus[]
  onPick: (status: CareStatus) => void
}) {
  return vehicle.kind === 'car' ? (
    <OnCar vehicle={vehicle} care={care} onPick={onPick} />
  ) : (
    <OnMoto vehicle={vehicle} care={care} onPick={onPick} />
  )
}

function Label({
  status,
  align,
  onPress,
}: {
  status: CareStatus
  align: 'left' | 'right' | 'center'
  onPress: () => void
}) {
  const words = useWords()
  const due = status.urgency !== 'later'
  return (
    <Press
      onPress={onPress}
      accessibilityLabel={`${words.job(status.reminder.item, status.reminder.title)}, ${words.careLeft(status)}`}
    >
      <Text
        variant="small"
        style={{ textAlign: align }}
        numberOfLines={2}
        maxFontSizeMultiplier={1.1}
      >
        {words.job(status.reminder.item, status.reminder.title)}
      </Text>
      <Text
        variant={due ? 'small' : 'caption'}
        tone={due ? 'ink' : 'ink2'}
        style={{ textAlign: align }}
        numberOfLines={1}
        maxFontSizeMultiplier={1.1}
      >
        {words.careLeft(status)}
      </Text>
    </Press>
  )
}

/** The line from a part to its label, edged so it shows on any paint and any glass. */
function Lead({ d }: { d: string }) {
  const face = useFace()
  const { color, scheme } = useTheme()
  return (
    <>
      <Path
        d={d}
        fill="none"
        stroke={scheme === 'dark' ? INK : '#FFFFFF'}
        strokeOpacity={0.55}
        strokeWidth={4}
      />
      <Path d={d} fill="none" stroke={face?.ink2 ?? color.ink3} strokeWidth={1.4} />
    </>
  )
}

function Pin({ x, y, due }: { x: number; y: number; due: boolean }) {
  return (
    <>
      <Circle cx={x} cy={y} r={11.4} fill={due ? '#FFFFFF' : INK} fillOpacity={0.45} />
      <Circle
        cx={x}
        cy={y}
        r={8.5}
        fill={due ? YELLOW : INK}
        stroke={due ? INK : '#FFFFFF'}
        strokeWidth={4}
      />
    </>
  )
}

function OnCar({
  vehicle,
  care,
  onPick,
}: {
  vehicle: Vehicle
  care: readonly CareStatus[]
  onPick: (s: CareStatus) => void
}) {
  const [width, setWidth] = useState(340)
  const height = 372
  const carHeight = 352
  const carWidth = carHeight * 0.47
  const left = (width - carWidth) / 2
  const column = left - 12
  // Labels keep their part's height until two would touch, then the lower gives way.
  const place = (side: 'left' | 'right') => {
    let floor = 0
    return care
      .map((status) => ({ status, spot: ON_CAR[status.reminder.item] }))
      .filter((x) => x.spot?.side === side)
      .sort((a, b) => (a.spot?.y ?? 0) - (b.spot?.y ?? 0))
      .slice(0, 5)
      .map(({ status, spot }) => {
        const y = (spot?.y ?? 0) * carHeight + 10
        const at = Math.min(height - 44, Math.max(floor, y - 20))
        floor = at + GAP
        return { status, side, x: left + (spot?.x ?? 0) * carWidth, y, at }
      })
  }
  const labels = [...place('left'), ...place('right')]
  return (
    <View style={{ height }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 10, alignItems: 'center' }}>
        <CarFromAbove paint={vehicle.paint} height={carHeight} />
      </View>
      <Svg width={width} height={height} style={{ position: 'absolute' }} pointerEvents="none">
        {labels.map(({ status, side, x, y, at }) => {
          const end = side === 'left' ? column + 2 : width - column - 2
          return <Lead key={status.reminder.id} d={`M${x} ${y}L${end} ${at + 20}`} />
        })}
        {labels.map(({ status, x, y }) => (
          <Pin key={status.reminder.id} x={x} y={y} due={status.urgency !== 'later'} />
        ))}
      </Svg>
      {labels.map(({ status, side, at }) => (
        <View
          key={status.reminder.id}
          style={{
            position: 'absolute',
            top: at,
            width: column,
            ...(side === 'left' ? { left: 0 } : { right: 0 }),
          }}
        >
          <Label
            status={status}
            align={side === 'left' ? 'right' : 'left'}
            onPress={() => onPick(status)}
          />
        </View>
      ))}
    </View>
  )
}

function OnMoto({
  vehicle,
  care,
  onPick,
}: {
  vehicle: Vehicle
  care: readonly CareStatus[]
  onPick: (s: CareStatus) => void
}) {
  const { scheme } = useTheme()
  const window = useWindowDimensions()
  const [width, setWidth] = useState(Math.min(window.width, 520) - 36)
  const art = Math.min(330, width - 16)
  const artHeight = art / 1.48
  const top = 78
  const height = top + artHeight + 66
  // The picture stands on the bottom of its box, a little shadow under the tyres.
  const ground = top + artHeight - art * 0.03
  const long = art * 0.96
  const left = (width - art) / 2
  const row = (which: 'top' | 'bottom') => {
    const list = care
      .map((status) => ({ status, spot: ON_MOTO[status.reminder.item] }))
      .filter((x) => x.spot?.row === which)
      .sort((a, b) => (a.spot?.x ?? 0) - (b.spot?.x ?? 0))
      .slice(0, 3)
    const slot = width / Math.max(1, list.length)
    return list.map(({ status, spot }, i) => ({
      status,
      which,
      x: left + (art - long) / 2 + (spot?.x ?? 0) * long,
      y: ground - (spot?.up ?? 0) * long,
      label: slot * i,
      slot,
    }))
  }
  const labels = [...row('top'), ...row('bottom')]
  return (
    <View style={{ height }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={{ position: 'absolute', left, bottom: height - top - artHeight }}>
        <VehicleArt vehicle={vehicle} width={art} dark={scheme === 'dark'} />
      </View>
      <Svg width={width} height={height} style={{ position: 'absolute' }} pointerEvents="none">
        {labels.map(({ status, which, x, y, label, slot }) => {
          const from = label + slot / 2
          const edge = which === 'top' ? 46 : height - 44
          const bend = which === 'top' ? top - 8 : top + artHeight + 10
          return <Lead key={status.reminder.id} d={`M${from} ${edge}V${bend}H${x}V${y}`} />
        })}
        {labels.map(({ status, x, y }) => (
          <Pin key={status.reminder.id} x={x} y={y} due={status.urgency !== 'later'} />
        ))}
      </Svg>
      {labels.map(({ status, which, label, slot }) => (
        <View
          key={status.reminder.id}
          style={{
            position: 'absolute',
            left: label,
            width: slot,
            ...(which === 'top' ? { top: 0 } : { bottom: 0 }),
          }}
        >
          <Label status={status} align="center" onPress={() => onPick(status)} />
        </View>
      ))}
    </View>
  )
}
