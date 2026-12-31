import { customKey, drawnLook, SHAPES, type Vehicle } from '@kete/shared'
import { Asset } from 'expo-asset'
import { File, Paths } from 'expo-file-system'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { useEffect } from 'react'
import { reportError } from '@/lib/errors'
import { isOnline } from '@/lib/online'
import { createJsonStore } from '@/lib/store'
import { drawVehicle, type Index, useIndex } from '@/ui/car/library'
import { posed } from '@/ui/car/snapshot'
import { nearestPaint } from '@/ui/VehicleArt'
import { vehicleArt } from '@/ui/vehicles.generated'

type View = 'side' | 'turned' | 'top'
/** What each view was drawn from, and the picture of it. An iPhone moves the app's folder on an update, so only its name is kept. */
type Views = Partial<Record<View, { of: string; name: string }>>

/**
 * The vehicles as pictures, because a widget cannot draw one: side on, from the side its
 * driver turned it to, and from above for its parking bay. What was drawn last stays
 * until a newer one is ready, so a widget is never left without its car.
 */
const store = createJsonStore<Record<string, Views>>('kete-widget-pictures', (v) =>
  v && typeof v === 'object' ? (v as Record<string, Views>) : {},
)
const KEY = 'all'
/** What the app's own drawings begin with, once they are files. */
const STILL = 'widget-'
export const useWidgetPictures = () => store.useValue(KEY)
/** A shape standing in for a drawing has no plate, and is with the others whichever view it is. */
export const pictureFile = (view: View, name: string) =>
  new File(view === 'turned' && !name.startsWith(STILL) ? posed() : Paths.cache, name)

/** The turned ones have a plate on them, so they go with the account they belong to. */
export function forgetPictures(): void {
  store.remove(KEY)
  if (posed().exists) posed().delete()
}

/** Sharp at three pixels to the point on the widest widget, and small enough to be let in. */
const WIDTH = 480
const TOP = 300

/** One of the app's own drawings, as a file of its own. */
async function still(module: number, name: string, width: number): Promise<string> {
  const file = new File(Paths.cache, `${STILL}${name}-${width}.png`)
  if (file.exists) return file.uri
  const { localUri } = await Asset.fromModule(module).downloadAsync()
  if (!localUri) throw new Error('Drawing unavailable')
  const image = await ImageManipulator.manipulate(localUri).resize({ width }).renderAsync()
  try {
    const saved = await image.saveAsync({ format: SaveFormat.PNG })
    // Another run may have finished first.
    if (file.exists) new File(saved.uri).delete()
    else new File(saved.uri).move(file)
    return file.uri
  } finally {
    image.release()
  }
}

/** Its shape, for a vehicle with no drawing of its own yet, which has only the one side. */
const shape = ({ body }: Vehicle, paint: ReturnType<typeof nearestPaint>) =>
  still(vehicleArt[SHAPES[body]][paint], `${body}-${paint}`, 900)

async function draw(view: View, vehicle: Vehicle, turn: number, index: Index): Promise<string> {
  const paint = nearestPaint(vehicle.paint)
  if (view === 'top') return still(vehicleArt.top[paint], `top-${paint}`, TOP)
  const pose =
    view === 'turned' ? { turn, plate: { text: vehicle.plate, ev: vehicle.ev_plate } } : undefined
  return (await drawVehicle(index, vehicle, WIDTH, pose)) ?? shape(vehicle, paint)
}

/** Draws whichever of a vehicle's pictures are missing or out of date. */
async function redraw(vehicle: Vehicle, turn: number, index: Index): Promise<Views> {
  const { look, body, paint, custom, plate, ev_plate: ev } = vehicle
  const drawn = drawnLook(look ?? '', index, body)
  const model = `${drawn}.${drawn ? index[drawn] : ''}.${body}.${paint}${customKey(custom)}`
  const wanted: Record<View, string> = {
    side: model,
    turned: `${model}.${turn}.${plate}.${ev}`,
    top: paint,
  }
  const made: Views = {}
  // A motorcycle has no drawing from above. Its bay shows it from the side.
  const views: View[] =
    vehicle.kind === 'motorcycle' ? ['side', 'turned'] : ['side', 'turned', 'top']
  for (const view of views) {
    const kept = store.get(KEY)[vehicle.id]?.[view]
    if (kept?.of === wanted[view] && pictureFile(view, kept.name).exists) continue
    try {
      const uri = await draw(view, vehicle, turn, index)
      made[view] = { of: wanted[view], name: fileName(uri) }
    } catch (error) {
      // Tried again next time. Whatever was drawn before stays until then.
      if (isOnline()) reportError(error, { where: 'widget pictures', look: drawn ?? body })
    }
  }
  return made
}

/** Keeps the pictures of every vehicle as its paint, plate, model and turn are now. */
export function useDrawnVehicles(vehicles: readonly Vehicle[], turn: number): void {
  const { data: index } = useIndex()
  useEffect(() => {
    if (!index) return
    let live = true
    const all = async () => {
      for (const vehicle of vehicles) {
        const made = await redraw(vehicle, turn, index)
        if (!live) return
        // Together, because each time they change every widget is drawn again.
        if (Object.keys(made).length === 0) continue
        const now = store.get(KEY)
        store.set(KEY, { ...now, [vehicle.id]: { ...now[vehicle.id], ...made } })
      }
      const ids = new Set(vehicles.map((v) => v.id))
      const now = store.get(KEY)
      if (Object.keys(now).some((id) => !ids.has(id)))
        store.set(KEY, Object.fromEntries(Object.entries(now).filter(([id]) => ids.has(id))))
      // Every side it was turned to on the way, and every plate it no longer wears.
      const worn = new Set(Object.values(store.get(KEY)).map((views) => views.turned?.name))
      if (posed().exists) for (const file of posed().list()) if (!worn.has(file.name)) file.delete()
    }
    all().catch((error) => reportError(error, { where: 'widget pictures' }))
    return () => {
      live = false
    }
  }, [vehicles, turn, index])
}

const fileName = (uri: string) => decodeURIComponent(uri.split('/').pop() ?? '')
