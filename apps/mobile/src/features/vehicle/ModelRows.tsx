import {
  type CatalogueModel,
  genIn,
  type Spec,
  specOf,
  type VehicleKind,
  yearsOf,
} from '@kete/shared'
import { useTranslation } from 'react-i18next'
import { Keyboard } from 'react-native'
import { loadCatalogue } from '@/data'
import { today } from '@/lib/dates'
import { Chip, ChipScroll, PickField, Section } from '@/ui'
import { ModelSheet } from './ModelSheet'

/** The spec sold that year, keeping the engine already chosen when there still is one. */
function specIn(model: CatalogueModel, year: number, label?: string): Spec | null {
  const gen = genIn(model, year)
  const engine = gen.engines.find((e) => e.label === label) ?? gen.engines[0]
  return engine ? specOf(loadCatalogue(), model, gen, engine) : null
}

/** Which one it is: the model, then the year and engine once there is a model to have them. */
export function ModelRows({
  kind,
  spec,
  year,
  name,
  open,
  onOpen,
  onSpec,
  onOther,
}: {
  kind: VehicleKind
  spec: Spec | null
  year: number
  /** What to call it when the catalogue does not have it. */
  name: string | null
  open: boolean
  onOpen: (open: boolean) => void
  onSpec: (spec: Spec, year: number) => void
  onOther: (typed: string) => void
}) {
  const { t } = useTranslation()
  const thisYear = +today().slice(0, 4)
  const choose = (model: CatalogueModel, y: number, label?: string) => {
    const next = specIn(model, y, label)
    if (next) onSpec(next, y)
  }
  const engines = spec?.gen.engines ?? []
  return (
    <>
      <PickField
        label={t(kind === 'car' ? 'vehicle.car' : 'vehicle.motorcycle')}
        value={spec ? `${spec.make} ${spec.model.name}` : name}
        placeholder={t('vehicle.pick')}
        onPress={() => {
          // Or it comes back when the list closes, over the rest of the form.
          Keyboard.dismiss()
          onOpen(true)
        }}
      />
      {spec ? (
        <Section title={t('vehicle.year')}>
          <ChipScroll>
            {yearsOf(spec.model, thisYear).map((y) => (
              <Chip
                key={y}
                title={String(y)}
                on={y === year}
                onPress={() => y !== year && choose(spec.model, y, spec.engine.label)}
              />
            ))}
          </ChipScroll>
        </Section>
      ) : null}
      {spec && engines.length > 1 ? (
        <Section title={t('vehicle.engine')}>
          <ChipScroll>
            {engines.map((e) => (
              <Chip
                key={e.label}
                title={e.label}
                on={e.label === spec.engine.label}
                onPress={() => e.label !== spec.engine.label && choose(spec.model, year, e.label)}
              />
            ))}
          </ChipScroll>
        </Section>
      ) : null}
      <ModelSheet
        key={kind}
        open={open}
        onClose={() => onOpen(false)}
        kind={kind}
        onPick={(model) => {
          const sold = yearsOf(model, thisYear)
          choose(model, sold[Math.min(sold.length - 1, 3)] ?? thisYear)
        }}
        onOther={(typed) => onOther(typed.slice(0, 60))}
      />
    </>
  )
}
