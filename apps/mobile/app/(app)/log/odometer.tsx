import type { Entry, Vehicle } from '@kete/shared'
import { useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Draft } from '@/features/log/draft'
import { OdometerSheet, type OdometerValue } from '@/features/log/parts'
import { useLogForm, useLogTarget } from '@/features/log/useLogForm'
import { NoVehicle } from '@/features/NoVehicle'
import { useStatusBar, useToast } from '@/ui'

/** Just the reading, over whatever screen was showing. */
export default function OdometerRoute() {
  const { vehicle, draft } = useLogTarget()
  return vehicle ? <Reading vehicle={vehicle} draft={draft} /> : <NoVehicle />
}

function Reading({ vehicle, draft }: { vehicle: Vehicle; draft: Draft }) {
  const { t } = useTranslation()
  const router = useRouter()
  const toast = useToast()
  // Its sheet dims whatever was showing, right up to the clock.
  useStatusBar(true)
  const form = useLogForm({ vehicle, existing: null, draft, poi: null, kinds: ['odometer'] })
  const [open, setOpen] = useState(true)
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(leaving.current), [])
  const leave = () => {
    // Once: a second tap on the way out would close the screen behind as well.
    if (leaving.current) return
    setOpen(false)
    // Lets the sheet slide away before the screen behind it is given back.
    leaving.current = setTimeout(() => router.back(), 210)
  }
  const save = (value: OdometerValue) => {
    // A second tap while it slides away is not a second reading.
    if (leaving.current || value.source === 'guess' || value.km === null) return
    const entry = form.build(0, {}, 'odometer')
    const saved = form.save({ ...entry, odo_km: value.km, odo_source: value.source } as Entry)
    if (saved) toast({ title: t('saved') })
  }
  return (
    <OdometerSheet
      inPlace
      readingOnly
      open={open}
      onClose={leave}
      value={form.odo}
      onChange={save}
      readings={form.summary.readings}
      expected={form.expected}
      at={form.at}
    />
  )
}
