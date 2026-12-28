import {
  type CatalogueModel,
  type ChargePlace,
  FREE,
  formatKm,
  formatPlate,
  formatRmShort,
  genIn,
  isPlausiblePlate,
  kmForAge,
  newId,
  PAINTS,
  PLATE_MAX,
  regionOfPlate,
  roadTaxSen,
  type Spec,
  specOf,
  type Vehicle,
  type VehicleKind,
  validateRow,
  yearsOf,
} from '@kete/shared'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Keyboard, TextInput, View } from 'react-native'
import {
  loadCatalogue,
  useActions,
  useCurrentVehicle,
  useOwnGarage,
  usePeople,
  useReference,
  useVehicles,
} from '@/data'
import { Refused } from '@/features/log/parts'
import { GarageLoading } from '@/features/NoVehicle'
import { BodyPicker, ChargesAt, type Goes, GoesIn, powerFor } from '@/features/vehicle/details'
import { ModelSheet } from '@/features/vehicle/ModelSheet'
import { type Styled, StyleEditor } from '@/features/vehicle/StyleEditor'
import { today } from '@/lib/dates'
import { useTheme } from '@/theme'
import {
  Button,
  Card,
  Chip,
  ChipScroll,
  Empty,
  Field,
  PickField,
  PlateBlank,
  Progress,
  plateFont,
  plateInk,
  Row,
  Rows,
  Screen,
  Section,
  Segmented,
  Tag,
  Text,
  TopBar,
  useToast,
} from '@/ui'

/** Plate, model, paint. That is the whole setup, and everything after the plate can be left as it is. */
export default function AddVehicle() {
  const { t } = useTranslation()
  const router = useRouter()
  const garage = useOwnGarage()
  const mine = useVehicles().filter((v) => v.garage_id === garage?.id)
  if (garage && !garage.pro && mine.length >= FREE.vehicles) {
    return (
      <Screen
        bar={<TopBar close />}
        footer={<Button title={t('pro.title')} onPress={() => router.replace('/settings/pro')} />}
      >
        <Empty
          icon="garage-fill"
          title={t('vehicle.limitTitle')}
          detail={t('vehicle.limitDetail')}
        />
      </Screen>
    )
  }
  return garage ? (
    <Adding garageId={garage.id} count={mine.length} />
  ) : (
    <Screen bar={<TopBar close />}>
      <GarageLoading />
    </Screen>
  )
}

const FACES_IN_ORDER = ['kuning', 'malam', 'perak', 'laut', 'merah', 'jalan'] as const

function Adding({ garageId, count }: { garageId: string; count: number }) {
  const { t } = useTranslation()
  const router = useRouter()
  const toast = useToast()
  const { reference } = useReference()
  const { addVehicle } = useActions()
  const [, choose] = useCurrentVehicle()
  const [person] = usePeople(garageId)
  const thisYear = +today().slice(0, 4)

  const [step, setStep] = useState<'about' | 'style'>('about')
  const [picking, setPicking] = useState(false)
  const pick = () => {
    // Or it comes back when the list closes, over the rest of the form.
    Keyboard.dismiss()
    setPicking(true)
  }
  const [kind, setKind] = useState<VehicleKind>('car')
  const [plate, setPlate] = useState('')
  const [missing, setMissing] = useState(false)
  const [model, setModel] = useState<CatalogueModel | null>(null)
  const [year, setYear] = useState(thisYear)
  const [engineLabel, setEngineLabel] = useState<string | null>(null)
  const [typed, setTyped] = useState<string | null>(null)
  const [body, setBody] = useState<Vehicle['body']>('hatch')
  const [goes, setGoes] = useState<Goes | null>(null)
  const [chargesAt, setChargesAt] = useState<ChargePlace>('home')
  const [odometer, setOdometer] = useState('')
  const [style, setStyle] = useState<Partial<Styled>>({})

  const spec: Spec | null = useMemo(() => {
    if (!model) return null
    const gen = genIn(model, year)
    const engine = gen.engines.find((e) => e.label === engineLabel) ?? gen.engines[0]
    return engine ? specOf(loadCatalogue(), model, gen, engine) : null
  }, [model, year, engineLabel])

  const suggested: Goes = spec
    ? spec.engine.power === 'ev'
      ? 'electric'
      : (spec.engine.grade ?? (spec.engine.power === 'diesel' ? 'diesel' : '95'))
    : '95'
  const fuel = goes ?? suggested
  const power = powerFor(fuel, spec?.engine.power ?? 'petrol')
  // Somebody who says "electric" about a petrol engine picked the wrong engine.
  const agrees = !spec || (spec.engine.power === 'ev') === (power === 'ev')
  const engine = agrees ? spec?.engine : undefined

  const [id] = useState(() => newId())
  const vehicle: Vehicle = {
    id,
    garage_id: garageId,
    kind,
    power,
    plate: plate || t('vehicle.platePlaceholder'),
    ev_plate: power === 'ev',
    name: null,
    make: spec?.make ?? null,
    model: spec?.model.name ?? (typed?.trim() || null),
    year: spec ? year : null,
    catalogue_id: agrees && spec ? spec.id : null,
    body: spec?.gen.body ?? body,
    cc: engine?.cc ?? null,
    motor_kw: engine?.kw ?? null,
    tank_ml: power === 'ev' ? null : (engine?.tank ?? null),
    battery_wh: engine?.battery ?? null,
    grade: fuel === 'electric' ? null : fuel,
    look: spec?.gen.look ?? null,
    paint: style.paint ?? PAINTS[spec?.model.paint ?? (kind === 'car' ? 'white' : 'black')],
    face: style.face ?? FACES_IN_ORDER[count % FACES_IN_ORDER.length] ?? 'kuning',
    region: regionOfPlate(plate) ?? 'peninsular',
    saloon: engine?.saloon ?? null,
    start_km: Number(odometer.replace(/\D/g, '')) || 0,
    start_at: Date.now(),
    daily_km: null,
    charges_at: power === 'ev' || power === 'phev' ? chargesAt : null,
    road_tax_until: null,
    insurance_until: null,
    insurer: null,
    ncd_percent: null,
    claim_sen: null,
    person_id: person?.id ?? null,
    sort: count,
    archived_at: null,
  }
  const checked = validateRow('vehicle', vehicle)
  const tax = roadTaxSen(vehicle, reference.roadTax)

  const next = () => {
    if (!isPlausiblePlate(plate)) {
      setMissing(true)
      return
    }
    if (checked.ok) setStep('style')
  }
  const done = () => {
    if (!checked.ok) {
      setStep('about')
      return
    }
    addVehicle(checked.row, engine ?? null)
    choose(vehicle.id)
    toast({ title: t('vehicle.ready', { name: vehicle.model ?? vehicle.plate }) })
    router.dismissTo('/')
  }
  const bar = (
    <TopBar
      onBack={step === 'style' ? () => setStep('about') : undefined}
      center={
        <View style={{ width: 118 }}>
          <Progress value={step === 'about' ? 0.35 : 1} total={20} height={15} />
        </View>
      }
    />
  )

  if (step === 'style') {
    return (
      <Screen bar={bar} footer={<Button title={t('done')} onPress={done} />}>
        <Text variant="title" accessibilityRole="header" style={{ paddingVertical: 6 }}>
          {t('vehicle.styleTitle')}
        </Text>
        <StyleEditor
          vehicle={vehicle}
          onChange={(change) => setStyle((s) => ({ ...s, ...change }))}
        />
      </Screen>
    )
  }
  const years = model ? yearsOf(model, thisYear) : []
  const engines = spec?.gen.engines ?? []
  return (
    <Screen
      keyboard
      bar={bar}
      footer={<Button title={t('next')} disabled={!!plate && !checked.ok} onPress={next} />}
      className="gap-4"
    >
      <Text variant="title" accessibilityRole="header" style={{ paddingTop: 6 }}>
        {t('vehicle.addTitle')}
      </Text>
      <Segmented
        value={kind}
        onChange={(k) => {
          setKind(k)
          setModel(null)
          setTyped(null)
          setGoes(null)
          setBody(k === 'car' ? 'hatch' : 'kapcai')
        }}
        options={[
          { value: 'car', title: t('vehicle.car'), icon: 'car-profile-fill' },
          { value: 'motorcycle', title: t('vehicle.motorcycle'), icon: 'motorcycle-fill' },
        ]}
      />
      <PlateInput
        value={plate}
        ev={power === 'ev'}
        error={missing && !isPlausiblePlate(plate)}
        onChange={(text) => {
          setPlate(text)
          setMissing(false)
        }}
        onSubmit={() => (model || typed !== null ? undefined : pick())}
      />
      <PickField
        label={t(kind === 'car' ? 'vehicle.car' : 'vehicle.motorcycle')}
        value={spec ? `${spec.make} ${spec.model.name}` : typed}
        placeholder={t('vehicle.pick')}
        onPress={pick}
      />
      {model ? (
        <Section title={t('vehicle.year')}>
          <ChipScroll>
            {years.map((y) => (
              <Chip key={y} title={String(y)} on={y === year} onPress={() => setYear(y)} />
            ))}
          </ChipScroll>
        </Section>
      ) : null}
      {engines.length > 1 ? (
        <Section title={t('vehicle.engine')}>
          <ChipScroll>
            {engines.map((e) => (
              <Chip
                key={e.label}
                title={e.label}
                on={e.label === spec?.engine.label}
                onPress={() => {
                  setEngineLabel(e.label)
                  setGoes(null)
                }}
              />
            ))}
          </ChipScroll>
        </Section>
      ) : null}
      {typed !== null ? (
        <>
          <Field
            label={t('vehicle.model')}
            placeholder={t('vehicle.searchModels')}
            value={typed}
            onChangeText={setTyped}
            maxLength={60}
          />
          <BodyPicker kind={kind} value={body} onChange={setBody} />
        </>
      ) : null}
      {vehicle.tank_ml || vehicle.battery_wh ? (
        <Card className="py-1">
          <Rows>
            {vehicle.tank_ml ? (
              <Row
                title={`${vehicle.tank_ml / 1000} L`}
                detail={t('vehicle.tank')}
                end={<Tag light="green" title={t('vehicle.filledIn')} />}
              />
            ) : null}
            {vehicle.battery_wh ? (
              <Row
                title={`${Math.round(vehicle.battery_wh / 100) / 10} kWh`}
                detail={t('vehicle.battery')}
                end={<Tag light="green" title={t('vehicle.filledIn')} />}
              />
            ) : null}
            {vehicle.motor_kw && tax !== null && power === 'ev' ? (
              <Row
                title={`${vehicle.motor_kw} kW`}
                detail={t('vehicle.motor')}
                end={
                  <Text variant="support" tone="ink2">
                    {t('vehicle.roadTaxYear', { amount: formatRmShort(tax) })}
                  </Text>
                }
              />
            ) : null}
          </Rows>
        </Card>
      ) : null}
      <Field
        label={`${t('vehicle.odometer')}, ${t('vehicle.odometerUnsure').toLowerCase()}`}
        value={odometer}
        onChangeText={(text) => setOdometer(text.replace(/\D/g, ''))}
        keyboardType="number-pad"
        // Left alone, this is where the car is taken to be until there is a reading.
        placeholder={formatKm(kmForAge(kind, spec ? year : null, Date.now()))}
        suffix="km"
      />
      <Refused field={checked.ok || (!plate && checked.field === 'plate') ? null : checked.field} />
      {power === 'ev' && spec?.engine.power === 'ev' ? (
        <Section title={t('vehicle.chargeMost')}>
          <ChargesAt value={chargesAt} onChange={setChargesAt} />
        </Section>
      ) : (
        <Section title={t('vehicle.goesIn')}>
          <GoesIn value={fuel} onChange={setGoes} moto={kind === 'motorcycle'} />
        </Section>
      )}
      <ModelSheet
        key={kind}
        open={picking}
        onClose={() => setPicking(false)}
        kind={kind}
        onPick={(m) => {
          setModel(m)
          setTyped(null)
          setGoes(null)
          setEngineLabel(null)
          const sold = yearsOf(m, thisYear)
          setYear(sold[Math.min(sold.length - 1, 3)] ?? thisYear)
        }}
        onOther={(text) => {
          setModel(null)
          setTyped(text)
        }}
      />
    </Screen>
  )
}

/** Typed straight onto a plate, tidied into the way it is painted. */
function PlateInput({
  value,
  ev,
  error,
  onChange,
  onSubmit,
}: {
  value: string
  ev: boolean
  error: boolean
  onChange: (plate: string) => void
  onSubmit: () => void
}) {
  const { t } = useTranslation()
  const { color } = useTheme()
  return (
    <View className="items-center gap-2">
      <View className="w-full max-w-[340px]">
        <PlateBlank ev={ev} height={88} error={error ? color.bad : null}>
          <TextInput
            value={value}
            onChangeText={(text) => onChange(formatPlate(text))}
            placeholder={t('vehicle.platePlaceholder')}
            accessibilityLabel={t('vehicle.plate')}
            placeholderTextColor={ev ? 'rgba(11,12,14,0.24)' : 'rgba(255,255,255,0.28)'}
            selectionColor={plateInk(ev)}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            spellCheck={false}
            maxLength={PLATE_MAX + 2}
            returnKeyType="next"
            onSubmitEditing={onSubmit}
            allowFontScaling={false}
            style={{
              flex: 1,
              textAlign: 'center',
              fontFamily: plateFont(ev),
              fontSize: value.length > 9 ? 48 : 58,
              color: plateInk(ev),
              padding: 0,
              includeFontPadding: false,
            }}
          />
        </PlateBlank>
      </View>
      {error ? (
        <Text variant="small" color={color.bad} accessibilityRole="alert">
          {t('vehicle.plateMissing')}
        </Text>
      ) : null}
    </View>
  )
}
