import { type Body, drawnLook } from '@kete/shared'
import { useQuery } from '@tanstack/react-query'
import { Directory, File, Paths } from 'expo-file-system'
import { useEffect, useMemo, useState } from 'react'
import { api } from '@/data/api'
import { env } from '@/lib/env'
import { reportError } from '@/lib/errors'
import { isOnline } from '@/lib/online'
import { createJsonStore } from '@/lib/store'
import type { Model } from './renderer'
import { type Pose, prepare, snapshot, snapshotFile } from './snapshot'

/**
 * Every model's 3D drawing lives on our server and comes to the phone when
 * somebody has that car, about 200 KB each. It is kept, so it is there with no
 * signal. Until it arrives, and for a model not drawn yet, the plain drawing of
 * its shape stands in.
 */
export type Index = Record<string, string>

export const useIndex = () =>
  useQuery({
    queryKey: ['cars'],
    queryFn: () => api<Index>('/cars/index.json'),
    staleTime: 6 * 3_600_000,
  })

function folder(): Directory {
  const directory = new Directory(Paths.document, 'cars')
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true })
  return directory
}

async function fetchFile(name: string): Promise<File> {
  const file = new File(folder(), name)
  if (file.exists) return file
  // Its own name for each try, so two at once never take the file from each other.
  const part = new File(Paths.cache, `${name}.${Math.random().toString(36).slice(2)}`)
  await File.downloadFileAsync(`${env.apiUrl}/cars/${name}`, part)
  const kept = new File(folder(), name)
  if (kept.exists) part.delete()
  else part.move(kept)
  return new File(folder(), name)
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const loaded = new Map<string, Model>()
const loading = new Map<string, Promise<Model>>()

function loadCar(look: string, version: string): Promise<Model> {
  const key = `${look}.${version}`
  let work = loading.get(key)
  if (!work) {
    const load = async () => {
      const [mesh, picture] = await Promise.all([
        fetchFile(`${key}.kcar`),
        fetchFile(`${key}.webp`),
      ])
      const model = await prepare(mesh.uri, picture.uri)
      loaded.set(key, model)
      return model
    }
    work = load().catch(() => wait(1_500).then(load))
    loading.set(key, work)
    // A failure is tried again next time, and not remembered as the answer.
    work.catch(() => loading.delete(key))
  }
  return work
}

/** Which drawing stands for a look today, once the list of them is here. */
function useDrawn(
  wanted: string | null | undefined,
  body?: Body | null,
): { look: string; version: string } | null {
  const { data: index } = useIndex()
  return useMemo(() => {
    const look = index ? drawnLook(wanted ?? '', index, body) : null
    const version = look && index?.[look]
    return look && version ? { look, version } : null
  }, [wanted, index, body])
}

/** Where the small picture of a model is, or null for one that is not drawn yet. */
export function useCarThumb(wanted: string, body: Body): string | null {
  const drawn = useDrawn(wanted, body)
  return drawn && `${env.apiUrl}/cars/${drawn.look}-thumb.${drawn.version}.webp`
}

/** The 3D drawing of a model, or null while there is none to show. */
export function useCar(
  wanted: string | null | undefined,
  body?: Body | null,
): { model: Model; version: string } | null {
  const drawn = useDrawn(wanted, body)
  const look = drawn?.look ?? null
  const version = drawn?.version ?? null
  const key = version ? `${look}.${version}` : null
  const [, refresh] = useState(0)
  const model = key ? (loaded.get(key) ?? null) : null
  useEffect(() => {
    if (!look || !version || model) return
    let live = true
    loadCar(look, version)
      .then(() => live && refresh((n) => n + 1))
      .catch((error) => {
        if (isOnline()) reportError(error, { where: 'car drawing', look })
      })
    return () => {
      live = false
    }
  }, [look, version, model])
  // The same object until it changes, or everything that hangs on it runs again.
  return useMemo(() => (model && version ? { model, version } : null), [model, version])
}

/** A picture of a vehicle from any side, or null for a model that is not drawn yet. */
export async function drawVehicle(
  index: Index,
  { look: wanted, body, paint }: { look?: string | null; body: Body; paint: string },
  width: number,
  pose?: Pose,
): Promise<string | null> {
  const look = drawnLook(wanted ?? '', index, body)
  const version = look && index[look]
  if (!look || !version) return null
  const name = `${look}.${version}`
  const file = snapshotFile(name, paint, width, pose)
  if (file.exists) return file.uri
  return snapshot(await loadCar(look, version), name, paint, width, pose)
}

interface Picture {
  name: string
  /** The drawing it was made from. A better one replaces it. */
  of?: string
  aspect: number
}
const pictures = createJsonStore<Picture | null>('kete-car-pictures', (v) =>
  v && typeof v === 'object' && 'name' in v ? (v as Picture) : null,
)

/**
 * The same drawing side on, as a picture, for everywhere it does not turn. Made
 * once for each paint and kept, so a list of cars costs no more than photos do.
 */
export function useCarPicture(
  look: string | null | undefined,
  paint: string,
  body?: Body | null,
): { uri: string; aspect: number } | null {
  const key = `${look}:${paint}`
  const kept = pictures.useValue(key)
  const file = kept ? new File(Paths.cache, kept.name) : null
  const there = file?.exists ?? false
  const drawn = useDrawn(look, body)
  const now = drawn && `${drawn.look}.${drawn.version}`
  // With no signal there is no list, and the picture it has is the one to show.
  const done = there && (now === null || kept?.of === now)
  const car = useCar(done ? null : look, body)
  useEffect(() => {
    if (!car || !now || done) return
    snapshot(car.model, now, paint, 900)
      .then((uri) =>
        pictures.set(key, {
          of: now,
          name: decodeURIComponent(uri.split('/').pop() ?? ''),
          aspect: (car.model.length * 0.94) / car.model.height,
        }),
      )
      .catch((error) => reportError(error, { where: 'car picture', look: now }))
  }, [car, now, paint, done, key])
  return kept && file && there ? { uri: file.uri, aspect: kept.aspect } : null
}
