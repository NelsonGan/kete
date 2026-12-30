import { SHAPES, type Vehicle } from '@kete/shared'
import { Asset } from 'expo-asset'
import { File, Paths } from 'expo-file-system'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { useEffect } from 'react'
import { reportError } from '@/lib/errors'
import { isOnline } from '@/lib/online'
import { createJsonStore } from '@/lib/store'
import { drawVehicle, type Index, useIndex } from '@/ui/car/library'
import { nearestPaint } from '@/ui/VehicleArt'
import { vehicleArt } from '@/ui/vehicles.generated'

type View = 'side' | 'turned' | 'top'
/** What each view was drawn from, and where the picture of it is. */
type Views = Partial<Record<View, { of: string; uri: string }>>

/**
 * The vehicles as pictures, because a widget cannot draw one: side on, from the side its
 * driver turned it to, and from above for its parking bay. What was drawn last stays
 * until a newer one is ready, so a widget is never left without its car.
 */
const store = createJsonStore<Record<string, Views>>('kete-widget-pictures', (v) =>
  v && typeof v === 'object' ? (v as Record<string, Views>) : {},
)
const KEY = 'all'
export const useWidgetPictures = () => store.useValue(KEY)
/** They have a plate on them, so they go with the account they belong to. */
export function forgetPictures(): void {
  for (const { uri } of Object.values(store.get(KEY)).flatMap((views) => Object.values(views))) {
    const file = new File(uri)
    if (file.exists) file.delete()
  }
  store.remove(KEY)
}

/** Sharp at three pixels to the point on the widest widget, and small enough to be let in. */
const WIDTH = 480
const TOP = 300

/** One of the app's own drawings, as a file of its own. */
async function still(module: number, name: string, width: number): Promise<string> {
  const file = new File(Paths.cache, `widget-${name}-${width}.png`)
  if (file.exists) return file.uri
  const { localUri } = await Asset.fromModule(module).downloadAsync()
  if (!localUri) throw new Error('Drawing unavailable')
  const image = await ImageManipulator.manipulate(localUri).resize({ width }).renderAsync()
  try {
    const saved = await image.saveAsync({ format: SaveFormat.PNG })
    new File(saved.uri).move(file)
    return file.uri
  } finally {
    image.release()
  }
}

async function draw(view: View, vehicle: Vehicle, turn: number, index: Index): Promise<string> {
  const paint = nearestPaint(vehicle.paint)
  // A motorcycle is not drawn from above, and nothing asks for it.
  if (view === 'top') return still(vehicleArt.top[paint], `top-${paint}`, TOP)
  const pose =
    view === 'turned' ? { turn, plate: { text: vehicle.plate, ev: vehicle.ev_plate } } : undefined
  const own = await drawVehicle(index, vehicle, WIDTH, pose)
  // No drawing of its own yet, so its shape, which has only the one side.
  return own ?? still(vehicleArt[SHAPES[vehicle.body]][paint], `${vehicle.body}-${paint}`, 900)
}

/** Keeps the pictures of every vehicle as its paint, plate, model and turn are now. */
export function useDrawnVehicles(vehicles: readonly Vehicle[], turn: number): void {
  const { data: index } = useIndex()
  useEffect(() => {
    if (!index) return
    let live = true
    const all = async () => {
      for (const vehicle of vehicles) {
        const { id, look, body, paint, plate, ev_plate: ev } = vehicle
        const model = `${look}.${look ? index[look] : ''}.${body}.${paint}`
        const wanted: Record<View, string> = {
          side: model,
          turned: `${model}.${turn}.${plate}.${ev}`,
          top: paint,
        }
        const made: Views = {}
        for (const view of ['side', 'turned', 'top'] as const) {
          const kept = store.get(KEY)[id]?.[view]
          if (kept?.of === wanted[view] && new File(kept.uri).exists) continue
          made[view] = { of: wanted[view], uri: await draw(view, vehicle, turn, index) }
          if (!live) return
        }
        // Together, because each time they change every widget is drawn again.
        if (Object.keys(made).length === 0) continue
        const now = store.get(KEY)
        store.set(KEY, { ...now, [id]: { ...now[id], ...made } })
      }
      const ids = new Set(vehicles.map((v) => v.id))
      const now = store.get(KEY)
      if (Object.keys(now).some((id) => !ids.has(id)))
        store.set(KEY, Object.fromEntries(Object.entries(now).filter(([id]) => ids.has(id))))
    }
    all().catch((error) => {
      if (isOnline()) reportError(error, { where: 'widget pictures' })
    })
    return () => {
      live = false
    }
  }, [vehicles, turn, index])
}

export const fileName = (uri: string) => decodeURIComponent(uri.split('/').pop() ?? '')
