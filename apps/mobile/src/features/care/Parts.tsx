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
  service: { x: 0.5, y: 0.16, side: 'right' },
  engine_oil: { x: 0.5, y: 0.16, side: 'right' },
  battery: { x: 0.34, y: 0.29, side: 'left' },
  coolant: { x: 0.5, y: 0.08, side: 'left' },
  ev_coolant: { x: 0.5, y: 0.5, side: 'left' },
  cabin_filter: { x: 0.5, y: 0.41, side: 'right' },
  aircon: { x: 0.62, y: 0.33, side: 'right' },
  brake_fluid: { x: 0.12, y: 0.6, side: 'left' },
  brake_pads: { x: 0.12, y: 0.24, side: 'left' },
  tyres: { x: 0.89, y: 0.81, side: 'right' },
  tyre_rotation: { x: 0.89, y: 0.24, side: 'right' },
  alignment: { x: 0.11, y: 0.81, side: 'left' },
  wipers: { x: 0.42, y: 0.33, side: 'left' },
  transmission: { x: 0.5, y: 0.25, side: 'left' },
}
const ON_MOTO: Record<string, { x: number; y: number; row: 'top' | 'bottom' }> = {
  chain_lube: { x: 0.32, y: 0.66, row: 'top' },
  chain_set: { x: 0.32, y: 0.66, row: 'top' },
  engine_oil: { x: 0.5, y: 0.62, row: 'top' },
  gear_oil: { x: 0.24, y: 0.72, row: 'bottom' },
  cvt_belt: { x: 0.38, y: 0.72, row: 'bottom' },
  battery: { x: 0.42, y: 0.4, row: 'bottom' },
  brake_pads_front: { x: 0.83, y: 0.7, row: 'top' },
  tyre_front: { x: 0.86, y: 0.88, row: 'bottom' },
  tyre_rear: { x: 0.17, y: 0.82, row: 'bottom' },
  brake_pads_rear: { x: 0.17, y: 0.7, row: 'bottom' },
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

function OnCar({
  vehicle,
  care,
  onPick,
}: {
  vehicle: Vehicle
  care: readonly CareStatus[]
  onPick: (s: CareStatus) => void
}) {
  const face = useFace()
  const { color } = useTheme()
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
          return (
            <Path
              key={status.reminder.id}
              d={`M${x} ${y}L${end} ${at + 20}`}
              stroke={face?.ink2 ?? color.ink3}
              strokeWidth={1.4}
            />
          )
        })}
        {labels.map(({ status, x, y }) => (
          <Circle
            key={status.reminder.id}
            cx={x}
            cy={y}
            r={8.5}
            fill={status.urgency === 'later' ? INK : YELLOW}
            stroke={status.urgency === 'later' ? '#FFFFFF' : INK}
            strokeWidth={4}
          />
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
  const face = useFace()
  const { color, scheme } = useTheme()
  const window = useWindowDimensions()
  const [width, setWidth] = useState(Math.min(window.width, 520) - 36)
  const art = Math.min(330, width - 16)
  const artHeight = art / 1.48
  const top = 78
  const height = top + artHeight + 66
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
      x: left + (spot?.x ?? 0) * art,
      y: top + (spot?.y ?? 0) * artHeight,
      label: slot * i,
      slot,
    }))
  }
  const labels = [...row('top'), ...row('bottom')]
  return (
    <View style={{ height }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={{ position: 'absolute', left, top }}>
        <VehicleArt vehicle={vehicle} width={art} dark={scheme === 'dark'} />
      </View>
      <Svg width={width} height={height} style={{ position: 'absolute' }} pointerEvents="none">
        {labels.map(({ status, which, x, y, label, slot }) => {
          const from = label + slot / 2
          const edge = which === 'top' ? 46 : height - 44
          const bend = which === 'top' ? top - 8 : top + artHeight + 10
          return (
            <Path
              key={status.reminder.id}
              d={`M${from} ${edge}V${bend}H${x}V${y}`}
              fill="none"
              stroke={face?.ink2 ?? color.ink3}
              strokeWidth={1.4}
            />
          )
        })}
        {labels.map(({ status, x, y }) => (
          <Circle
            key={status.reminder.id}
            cx={x}
            cy={y}
            r={8.5}
            fill={status.urgency === 'later' ? INK : YELLOW}
            stroke={status.urgency === 'later' ? '#FFFFFF' : INK}
            strokeWidth={4}
          />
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
