import { Camera, type CameraRef, Map as MapView, Marker } from '@maplibre/maplibre-react-native'
import { type ReactNode, useMemo, useRef } from 'react'
import { View } from 'react-native'
import type { Position } from '@/lib/location'
import { INK, useTheme, YELLOW } from '@/theme'
import { Icon, Text } from '@/ui'
import { mapStyle } from './style'

export interface Pin {
  id: string
  lat: number
  lon: number
  on: boolean
  children: ReactNode
  onPress?: () => void
}

export const KL = { lat: 3.1478, lon: 101.6953 }

/** The map with the driver's own mark and a pin for each place. */
export function PlaceMap({
  centre,
  me,
  pins,
  zoom = 14,
  camera,
  bottom = 0,
  still,
}: {
  centre: { lat: number; lon: number }
  me: Position | null
  pins: readonly Pin[]
  zoom?: number
  camera?: React.Ref<CameraRef>
  /** Covered by a sheet, so the middle of what can be seen is higher up. */
  bottom?: number
  still?: boolean
}) {
  const { scheme, color } = useTheme()
  const style = useMemo(() => mapStyle(scheme), [scheme])
  // Only where it starts. Panning belongs to the driver after that.
  const start = useRef({ center: [centre.lon, centre.lat] as [number, number], zoom })
  return (
    <View className="flex-1" style={{ backgroundColor: color.canvas }}>
      <MapView
        style={{ flex: 1 }}
        mapStyle={style}
        logo={false}
        attribution={false}
        compass={false}
        touchPitch={false}
        touchRotate={false}
        dragPan={!still}
        touchZoom={!still}
        contentInset={{ top: 0, left: 0, right: 0, bottom }}
      >
        <Camera ref={camera} initialViewState={start.current} minZoom={5} maxZoom={17.5} />
        {me ? (
          <Marker id="me" lngLat={[me.lon, me.lat]} anchor="center">
            <View
              className="h-11 w-11 items-center justify-center rounded-full"
              style={{ backgroundColor: YELLOW, borderWidth: 3, borderColor: '#FFFFFF' }}
            >
              <View style={{ transform: [{ rotate: `${(me.heading ?? 45) - 45}deg` }] }}>
                <Icon name="navigation-arrow-fill" size={20} color={INK} />
              </View>
            </View>
          </Marker>
        ) : null}
        {pins.map((pin) => (
          <Marker
            key={pin.id}
            id={pin.id}
            lngLat={[pin.lon, pin.lat]}
            anchor={pin.on ? 'bottom' : 'center'}
            onPress={pin.onPress}
          >
            <View>{pin.children}</View>
          </Marker>
        ))}
      </MapView>
      <View pointerEvents="none" style={{ position: 'absolute', left: 14, bottom: bottom + 10 }}>
        <Text variant="caption" tone="ink2" style={{ fontSize: 11 }}>
          © OpenStreetMap
        </Text>
      </View>
    </View>
  )
}
