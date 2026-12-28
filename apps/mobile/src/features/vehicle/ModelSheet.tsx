import { type CatalogueModel, genIn, PAINTS, searchModels, type VehicleKind } from '@kete/shared'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { loadCatalogue } from '@/data'
import { Card, Chip, ChipScroll, Field, Icon, Row, Rows, Sheet, Text, VehicleArt } from '@/ui'

/** Every model there is, commonest first, found by typing any part of its name. */
export function ModelSheet({
  open,
  onClose,
  kind,
  onPick,
  onOther,
}: {
  open: boolean
  onClose: () => void
  kind: VehicleKind
  onPick: (model: CatalogueModel) => void
  onOther: (typed: string) => void
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [make, setMake] = useState<string | null>(null)
  const { makes, found, names } = useMemo(() => {
    const catalogue = loadCatalogue()
    const mine = catalogue.makes.filter((m) => m.kind.includes(kind))
    const within = make
      ? { ...catalogue, models: catalogue.models.filter((m) => m.make === make) }
      : catalogue
    return {
      makes: mine,
      names: new Map(catalogue.makes.map((m) => [m.id, m.name])),
      found: searchModels(within, query, kind, make ? 120 : 30),
    }
  }, [kind, query, make])
  return (
    <Sheet open={open} onClose={onClose} title={t('vehicle.which')}>
      <Field
        label={t('search')}
        placeholder={t('vehicle.searchModels')}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        end={<Icon name="magnifying-glass-bold" size={20} tone="ink3" />}
      />
      <ChipScroll>
        <Chip title={t('vehicle.allMakes')} on={make === null} onPress={() => setMake(null)} />
        {makes.slice(0, 60).map((m) => (
          <Chip
            key={m.id}
            title={m.name}
            on={make === m.id}
            onPress={() => setMake(make === m.id ? null : m.id)}
          />
        ))}
      </ChipScroll>
      <Card className="py-1">
        <Rows>
          {found.map((model, i) => {
            const latest = genIn(model, 2100)
            return (
              <Row
                key={model.id}
                start={
                  // Only the first few are drawn in full. Each is a download the first time.
                  <View className="w-[84px] items-center">
                    <VehicleArt
                      vehicle={{
                        body: latest.body,
                        paint: PAINTS[model.paint],
                        look: i < 8 ? latest.look : null,
                      }}
                      width={82}
                      shadow={false}
                    />
                  </View>
                }
                title={model.name}
                detail={names.get(model.make) ?? model.make}
                onPress={() => {
                  onPick(model)
                  onClose()
                }}
                chevron
              />
            )
          })}
          <Row
            start={
              <View className="h-10 w-10 items-center justify-center rounded-full bg-inset">
                <Icon name="plus-bold" size={20} />
              </View>
            }
            title={t('vehicle.notListed')}
            detail={query.trim() || undefined}
            onPress={() => {
              onOther(query.trim())
              onClose()
            }}
          />
        </Rows>
      </Card>
      {found.length === 30 ? (
        <Text variant="caption" tone="ink3" center>
          {t('vehicle.popular')}
        </Text>
      ) : null}
    </Sheet>
  )
}
