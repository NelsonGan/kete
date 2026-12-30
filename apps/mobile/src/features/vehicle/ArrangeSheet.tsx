import type { Vehicle } from '@kete/shared'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useActions } from '@/data'
import { useWords } from '@/features/words'
import { Card, Plate, Reorder, Sheet, Text, VehicleArt } from '@/ui'
import { arrange } from './arrange'

/** Cars and motorcycles apart, as the garage shows them. One alone has nowhere to go. */
const groups = (vehicles: readonly Vehicle[]) =>
  (['car', 'motorcycle'] as const)
    .map((kind) => vehicles.filter((v) => v.kind === kind))
    .filter((group) => group.length > 1)

export const canArrange = (vehicles: readonly Vehicle[]) => groups(vehicles).length > 0

/** The order vehicles are in everywhere: the garage, and every list to pick one from. */
export function ArrangeSheet({
  open,
  onClose,
  vehicles,
}: {
  open: boolean
  onClose: () => void
  vehicles: Vehicle[]
}) {
  const { t } = useTranslation()
  const words = useWords()
  const { write } = useActions()
  // Another phone may have sold the last one there was to move.
  const emptied = open && !canArrange(vehicles)
  useEffect(() => {
    if (emptied) onClose()
  }, [emptied, onClose])
  return (
    <Sheet open={open} onClose={onClose} title={t('garage.arrange')}>
      {groups(vehicles).map((group) => (
        <Card key={group[0]?.kind} className="py-1">
          <Reorder
            items={group.map((v) => ({
              id: v.id,
              label: `${v.plate}, ${words.vehicle(v)}`,
              body: (
                <>
                  <View className="w-[76px] items-center">
                    <VehicleArt vehicle={v} width={74} shadow={false} />
                  </View>
                  <View className="min-w-0 flex-1">
                    <Plate plate={v.plate} ev={v.ev_plate} size="sm" />
                    <Text variant="support" tone="ink3" numberOfLines={1}>
                      {words.vehicle(v)}
                    </Text>
                  </View>
                </>
              ),
            }))}
            onOrder={(ids) =>
              write(...arrange(vehicles, ids).map((put) => ({ table: 'vehicle' as const, put })))
            }
          />
        </Card>
      ))}
    </Sheet>
  )
}
