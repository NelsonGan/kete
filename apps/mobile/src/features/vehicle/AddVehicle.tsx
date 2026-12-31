import {
  type ChargePlace,
  FREE,
  formatKm,
  formatPlate,
  fromSpec,
  isPlausiblePlate,
  kmForAge,
  newId,
  PAINTS,
  PLATE_MAX,
  plateKey,
  regionOfPlate,
  type Spec,
  type Vehicle,
  type VehicleKind,
  validateRow,
} from '@kete/shared'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Keyboard, TextInput, View } from 'react-native'
import { useActions, useCurrentVehicle, useOwnGarage, usePeople, useVehicles } from '@/data'
import { Refused } from '@/features/log/parts'
import { GarageLoading } from '@/features/NoVehicle'
import { proScreen } from '@/lib/pro'
import { useTheme } from '@/theme'
import {
  Button,
  Empty,
  Field,
  Notice,
  PlateBlank,
  Progress,
  plateFont,
  plateInk,
  Screen,
  Section,
  Segmented,
  Text,
  TopBar,
  useToast,
} from '@/ui'
import { BodyPicker, ChargesAt, type Goes, GoesIn, goesFor, powerFor } from './details'
import { ModelRows } from './ModelRows'
import { type Styled, StyleEditor } from './StyleEditor'

/** Plate, model, paint. That is the whole setup, and everything after the plate can be left as it is. */
export function AddVehicle({
  onDone,
  onStyle,
  along = { about: 0.35, style: 1 },
}: {
  onDone: () => void
  /** The second step was reached. */
  onStyle?: () => void
  /** How far through each of the two steps is, when they are part of something longer. */
  along?: Record<'about' | 'style', number>
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const garage = useOwnGarage()
  const mine = useVehicles().filter((v) => v.garage_id === garage?.id)
  // The one being added here must not be what closes its own screen.
  const [id] = useState(() => newId())
  const others = mine.filter((v) => v.id !== id).length
  const full = Boolean(garage && !garage.pro && others >= FREE.vehicles)
  // Another phone can take the last place while this is being filled in. That is said
  // on the form, which keeps what was typed.
  const [begun, setBegun] = useState(false)
  if (garage && !full && !begun) setBegun(true)
  if (full && !begun) {
    return (
      <Screen
        bar={<TopBar close />}
        footer={
          <Button title={t('pro.buy')} onPress={() => router.replace(proScreen('vehicles'))} />
        }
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
    <Adding
      id={id}
      garageId={garage.id}
      count={others}
      full={full}
      along={along}
      onStyle={onStyle}
      onDone={onDone}
    />
  ) : (
    <Screen bar={<TopBar close />}>
      <GarageLoading />
    </Screen>
  )
}

const FACES_IN_ORDER = ['kuning', 'malam', 'perak', 'laut', 'merah', 'jalan'] as const

function Adding({
  id,
  garageId,
  count,
  full,
  along,
  onStyle,
  onDone,
}: {
  id: string
  garageId: string
  count: number
  full: boolean
  along: Record<'about' | 'style', number>
  onStyle?: () => void
  onDone: () => void
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const toast = useToast()
  const { addVehicle } = useActions()
  const [, choose] = useCurrentVehicle()
  const [person] = usePeople(garageId)
  const plates = useVehicles().flatMap((v) => (v.id === id ? [] : [plateKey(v.plate)]))
  // After the last one, wherever the others have been moved to.
  const last = Math.max(-1, ...useVehicles().flatMap((v) => (v.id === id ? [] : [v.sort])))

  const [step, setStep] = useState<'about' | 'style'>('about')
  const [picking, setPicking] = useState(false)
  const [kind, setKind] = useState<VehicleKind>('car')
  const [plate, setPlate] = useState('')
  const [missing, setMissing] = useState(false)
  const [picked, setPicked] = useState<{ spec: Spec; year: number } | null>(null)
  const spec = picked?.spec ?? null
  const [typed, setTyped] = useState<string | null>(null)
  const [body, setBody] = useState<Vehicle['body']>('hatch')
  const [goes, setGoes] = useState<Goes | null>(null)
  const [chargesAt, setChargesAt] = useState<ChargePlace>('home')
  const [odometer, setOdometer] = useState('')
  const [style, setStyle] = useState<Partial<Styled>>({})

  const known = picked ? fromSpec(picked.spec, picked.year) : null
  const suggested: Goes = known ? (known.power === 'ev' ? 'electric' : (known.grade ?? '95')) : '95'
  const fuel = goes ?? suggested
  const power = powerFor(fuel, known?.power ?? 'petrol')
  const vehicle: Vehicle = {
    id,
    garage_id: garageId,
    kind,
    plate: plate || t('vehicle.platePlaceholder'),
    ev_plate: power === 'ev',
    name: null,
    make: null,
    model: typed?.trim() || null,
    year: null,
    catalogue_id: null,
    body,
    cc: null,
    motor_kw: null,
    tank_ml: null,
    battery_wh: null,
    look: null,
    saloon: null,
    ...known,
    power,
    grade: fuel === 'electric' ? null : fuel,
    paint: style.paint ?? PAINTS[spec?.model.paint ?? (kind === 'car' ? 'white' : 'black')],
    custom: null,
    face: style.face ?? FACES_IN_ORDER[count % FACES_IN_ORDER.length] ?? 'kuning',
    region: regionOfPlate(plate) ?? 'peninsular',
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
    sort: last + 1,
    archived_at: null,
  }
  const choices = goesFor(kind, known?.power ?? null)
  const checked = validateRow('vehicle', vehicle)
  // Said and not refused: a plate can be on its way from one vehicle to the next.
  const twice = plate !== '' && plates.includes(plateKey(plate))

  const next = () => {
    if (!isPlausiblePlate(plate)) {
      setMissing(true)
      return
    }
    if (!checked.ok) return
    setStep('style')
    onStyle?.()
  }
  const done = () => {
    if (!checked.ok) {
      setStep('about')
      return
    }
    addVehicle(checked.row, spec?.engine ?? null)
    choose(vehicle.id)
    toast({ title: t('vehicle.ready', { name: vehicle.model ?? vehicle.plate }) })
    onDone()
  }
  const bar = (
    <TopBar
      onBack={step === 'style' ? () => setStep('about') : undefined}
      center={
        <View style={{ width: 118 }}>
          <Progress value={along[step]} total={20} height={15} />
        </View>
      }
    />
  )

  if (step === 'style') {
    return (
      <Screen bar={bar} footer={<Button title={t('done')} disabled={full} onPress={done} />}>
        {full ? (
          <Notice
            look="warn"
            icon="garage-fill"
            title={t('vehicle.limitTitle')}
            detail={t('vehicle.limitDetail')}
            onPress={() => router.push(proScreen('vehicles'))}
          />
        ) : null}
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
          setPicked(null)
          setTyped(null)
          setGoes(null)
          setBody(k === 'car' ? 'hatch' : 'kapcai')
        }}
        options={[
          { value: 'car', title: t('vehicle.car'), icon: 'car-profile-fill' },
          { value: 'motorcycle', title: t('vehicle.motorcycle'), icon: 'motorcycle-fill' },
        ]}
      />
      <Section title={t('vehicle.plate')}>
        <PlateInput
          value={plate}
          ev={power === 'ev'}
          error={missing && !isPlausiblePlate(plate)}
          onChange={(text) => {
            setPlate(text)
            setMissing(false)
          }}
          onSubmit={() => {
            if (spec || typed !== null) return
            Keyboard.dismiss()
            setPicking(true)
          }}
        />
        {twice ? (
          <Notice look="warn" icon="warning-fill" title={t('vehicle.plateTwice', { plate })} />
        ) : null}
      </Section>
      <ModelRows
        kind={kind}
        spec={spec}
        year={picked?.year ?? 0}
        name={typed}
        open={picking}
        onOpen={setPicking}
        onSpec={(next, year) => {
          setPicked({ spec: next, year })
          setTyped(null)
          // The grade they chose stays while it is the same model and still goes in it.
          setGoes((g) =>
            g && spec?.model.id === next.model.id && goesFor(kind, next.engine.power).includes(g)
              ? g
              : null,
          )
        }}
        onOther={(text) => {
          setPicked(null)
          setTyped(text)
        }}
      />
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
      <Field
        label={t('vehicle.odometer')}
        value={odometer}
        onChangeText={(text) => setOdometer(text.replace(/\D/g, ''))}
        keyboardType="number-pad"
        // Left alone, this is where the car is taken to be until there is a reading.
        placeholder={formatKm(kmForAge(kind, picked?.year ?? null, Date.now()))}
        suffix="km"
      />
      <Refused field={checked.ok || (!plate && checked.field === 'plate') ? null : checked.field} />
      {power === 'ev' && spec?.engine.power === 'ev' ? (
        <Section title={t('vehicle.chargeMost')}>
          <ChargesAt value={chargesAt} onChange={setChargesAt} />
        </Section>
      ) : choices.length > 1 ? (
        <Section title={t('vehicle.goesIn')}>
          <GoesIn value={fuel} onChange={setGoes} choices={choices} />
        </Section>
      ) : null}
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
