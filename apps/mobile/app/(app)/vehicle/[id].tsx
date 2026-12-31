import {
  corrected,
  findSpec,
  formatPlate,
  isPlausiblePlate,
  isSaloon,
  REGIONS,
  type Vehicle,
  validateRow,
  wiring,
} from '@kete/shared'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from 'react-native'
import { loadCatalogue, useActions, usePeople, useVehicle } from '@/data'
import { Refused } from '@/features/log/parts'
import { BodyPicker, ChargesAt, GoesIn, goesFor, powerFor } from '@/features/vehicle/details'
import { ModelRows } from '@/features/vehicle/ModelRows'
import { StyleEditor } from '@/features/vehicle/StyleEditor'
import {
  Button,
  Card,
  Chip,
  ChipWrap,
  Field,
  Row,
  Rows,
  Screen,
  Section,
  Segmented,
  Toggle,
  TopBar,
  useLeave,
} from '@/ui'

export default function VehicleRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const vehicle = useVehicle(id)
  return vehicle ? <Editor key={vehicle.id} vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

const whole = (text: string): number | null => {
  const n = Math.round(Number(text.replace(/[^\d.]/g, '')))
  return text.trim() && Number.isFinite(n) ? n : null
}

function Editor({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const leave = useLeave()
  const { write, saveVehicle } = useActions()
  const people = usePeople(vehicle.garage_id)
  const [draft, setDraft] = useState(vehicle)
  const [tank, setTank] = useState(draft.tank_ml ? String(draft.tank_ml / 1000) : '')
  const [cc, setCc] = useState(draft.cc ? String(draft.cc) : '')
  const [battery, setBattery] = useState(draft.battery_wh ? String(draft.battery_wh / 1000) : '')
  const [motor, setMotor] = useState(draft.motor_kw ? String(draft.motor_kw) : '')
  const set = (change: Partial<Vehicle>) => setDraft((d) => ({ ...d, ...change }))
  const ev = draft.power === 'ev'
  const plugs = ev || draft.power === 'phev'
  const [picking, setPicking] = useState(false)
  const spec = draft.catalogue_id ? findSpec(loadCatalogue(), draft.catalogue_id) : null

  const choices = goesFor(draft.kind, spec?.engine.power ?? null)

  /** The figures as they stand in their boxes. */
  const typed = (): Vehicle => {
    const litres = Number(tank.replace(/[^\d.]/g, ''))
    const kwh = Number(battery.replace(/[^\d.]/g, ''))
    return {
      ...draft,
      tank_ml: !ev && litres > 0 ? Math.round(litres * 1000) : null,
      cc: ev ? null : whole(cc),
      battery_wh: plugs && kwh > 0 ? Math.round(kwh * 1000) : null,
      motor_kw: plugs ? Number(motor.replace(/[^\d.]/g, '')) || null : null,
    }
  }
  const show = (next: Vehicle) => {
    setDraft(next)
    setTank(next.tank_ml ? String(next.tank_ml / 1000) : '')
    setCc(next.cc ? String(next.cc) : '')
    setBattery(next.battery_wh ? String(next.battery_wh / 1000) : '')
    setMotor(next.motor_kw ? String(next.motor_kw) : '')
  }
  // Refused here and not by the server, after the screen has said it is saved.
  const checked = validateRow('vehicle', {
    ...typed(),
    name: draft.name?.trim() || null,
    model: draft.model?.trim() || null,
  })
  const save = () => {
    if (!checked.ok) return
    // The studio saves these by itself, maybe since this screen was opened.
    const { paint, custom } = vehicle
    saveVehicle(vehicle, { ...checked.row, paint, custom })
    leave()
  }
  const remove = () =>
    Alert.alert(t('vehicle.removeTitle', { plate: vehicle.plate }), t('vehicle.removeDetail'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: () => {
          write({ table: 'vehicle', del: { id: vehicle.id, garage_id: vehicle.garage_id } })
          router.dismissTo('/garage')
        },
      },
    ])
  return (
    <Screen
      keyboard
      className="gap-4"
      bar={<TopBar title={t('vehicle.details')} close />}
      footer={
        <Button
          title={t('save')}
          disabled={!isPlausiblePlate(draft.plate) || !checked.ok}
          onPress={save}
        />
      }
    >
      <StyleEditor
        vehicle={{ ...draft, paint: vehicle.paint, custom: vehicle.custom }}
        onChange={set}
        onCustomise={() =>
          router.push({
            pathname: '/vehicle/studio/[id]',
            params: { id: vehicle.id, look: draft.look ?? '', body: draft.body },
          })
        }
      />
      <Field
        label={t('vehicle.name')}
        placeholder={t('vehicle.namePlaceholder')}
        value={draft.name ?? ''}
        onChangeText={(name) => set({ name })}
        maxLength={40}
      />
      <Field
        label={t('vehicle.plate')}
        value={draft.plate}
        onChangeText={(text) => set({ plate: formatPlate(text) })}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={16}
      />
      <ModelRows
        kind={draft.kind}
        spec={spec}
        year={draft.year ?? 0}
        name={[draft.make, draft.model].filter(Boolean).join(' ') || null}
        open={picking}
        onOpen={setPicking}
        onSpec={(next, year) => show(corrected(typed(), spec, next, year))}
        // Nothing the listed one was known for is true of this one.
        onOther={(model) =>
          show({
            ...draft,
            make: null,
            model: model || null,
            year: null,
            catalogue_id: null,
            look: null,
            saloon: null,
            tank_ml: null,
            cc: null,
            battery_wh: null,
            motor_kw: null,
            // Half electric is something only the list knows.
            ...wiring(
              draft,
              draft.power === 'ev' || draft.power === 'diesel' ? draft.power : 'petrol',
            ),
          })
        }
      />
      {spec ? null : (
        <>
          <Field
            label={t('vehicle.model')}
            placeholder={t('vehicle.searchModels')}
            value={draft.model ?? ''}
            onChangeText={(model) => set({ model })}
            maxLength={60}
          />
          <BodyPicker kind={draft.kind} value={draft.body} onChange={(body) => set({ body })} />
        </>
      )}
      {choices.length > 1 ? (
        <Section title={t('vehicle.goesIn')}>
          <GoesIn
            choices={choices}
            value={ev ? 'electric' : (draft.grade ?? '95')}
            onChange={(goes) =>
              set({
                grade: goes === 'electric' ? null : goes,
                ...wiring(draft, powerFor(goes, draft.power)),
              })
            }
          />
        </Section>
      ) : null}
      {plugs ? (
        <>
          <Section title={t('vehicle.chargeMost')}>
            <ChargesAt
              value={draft.charges_at ?? 'home'}
              onChange={(charges_at) => set({ charges_at })}
            />
          </Section>
          <Field
            label={t('vehicle.battery')}
            value={battery}
            onChangeText={setBattery}
            keyboardType="decimal-pad"
            suffix="kWh"
          />
          <Field
            label={t('vehicle.motor')}
            value={motor}
            onChangeText={setMotor}
            keyboardType="decimal-pad"
            suffix="kW"
          />
        </>
      ) : null}
      {ev ? null : (
        <>
          <Field
            label={t('vehicle.tank')}
            value={tank}
            onChangeText={setTank}
            keyboardType="decimal-pad"
            suffix="L"
          />
          <Field
            label={t('vehicle.engineSize')}
            value={cc}
            onChangeText={setCc}
            keyboardType="number-pad"
            suffix="cc"
          />
        </>
      )}
      <Refused field={checked.ok || checked.field === 'plate' ? null : checked.field} />
      <Section title={t('vehicle.region')}>
        <ChipWrap>
          {REGIONS.map((region) => (
            <Chip
              key={region}
              title={t(`regions.${region}`)}
              on={draft.region === region}
              onPress={() => set({ region })}
            />
          ))}
        </ChipWrap>
      </Section>
      {draft.kind === 'car' && !ev ? (
        <Section title={t('vehicle.roadTaxClass')}>
          <Segmented
            value={(draft.saloon ?? isSaloon(draft.body)) ? 'saloon' : 'other'}
            onChange={(v) => set({ saloon: v === 'saloon' })}
            options={[
              { value: 'saloon', title: t('vehicle.saloon') },
              { value: 'other', title: t('vehicle.nonSaloon') },
            ]}
          />
        </Section>
      ) : null}
      {people.length > 1 ? (
        <Section title={t('vehicle.driver')}>
          <ChipWrap>
            {people.map((p) => (
              <Chip
                key={p.id}
                title={p.name}
                on={draft.person_id === p.id}
                onPress={() => set({ person_id: p.id })}
              />
            ))}
          </ChipWrap>
        </Section>
      ) : null}
      <Card className="py-1">
        <Rows>
          {ev ? (
            <Row
              title={t('vehicle.evPlate')}
              end={
                <Toggle
                  label={t('vehicle.evPlate')}
                  on={draft.ev_plate}
                  onChange={(ev_plate) => set({ ev_plate })}
                />
              }
            />
          ) : null}
          <Row
            title={t(vehicle.archived_at ? 'vehicle.bringBack' : 'vehicle.sold')}
            detail={vehicle.archived_at ? null : t('vehicle.soldDetail')}
            chevron
            onPress={() => {
              write({
                table: 'vehicle',
                put: { ...vehicle, archived_at: vehicle.archived_at ? null : Date.now() },
              })
              router.dismissTo('/garage')
            }}
          />
          <Row title={t('vehicle.remove')} chevron onPress={remove} />
        </Rows>
      </Card>
    </Screen>
  )
}
