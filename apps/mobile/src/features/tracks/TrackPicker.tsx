import { useTranslation } from 'react-i18next'
import { useVehicles } from '@/data'
import { type IconName, OptionTile, TileGrid } from '@/ui'
import { TRACKS, type Track, toggleTrack, useTracks } from './choices'

const ICONS: Record<Track, IconName> = {
  fuel: 'gauge-fill',
  care: 'wrench-fill',
  cover: 'shield-check-fill',
  prices: 'gas-pump-fill',
  wash: 'drop-fill',
  work: 'briefcase-fill',
}

/** Any number of things to keep an eye on. */
export function TrackPicker() {
  const { t } = useTranslation()
  const tracks = useTracks()
  const vehicles = useVehicles()
  // Nobody with only electric ones cares what petrol costs.
  const electric = vehicles.length > 0 && vehicles.every((v) => v.power === 'ev')
  return (
    <TileGrid columns={2}>
      {TRACKS.filter((track) => track !== 'prices' || !electric).map((track) => (
        <OptionTile
          key={track}
          icon={ICONS[track]}
          title={t(`tracks.${track}`)}
          detail={t(`tracks.${track}Detail`)}
          on={tracks.includes(track)}
          onPress={() => toggleTrack(track)}
        />
      ))}
    </TileGrid>
  )
}
