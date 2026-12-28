import { useQuery } from '@tanstack/react-query'
import { Directory, File, Paths } from 'expo-file-system'
import { useEffect, useMemo, useState } from 'react'
import { api } from '@/data/api'
import { env } from '@/lib/env'
import { reportError } from '@/lib/errors'
import { isOnline } from '@/lib/online'
import { createJsonStore } from '@/lib/store'
import type { Model } from './renderer'
import { prepare, snapshot } from './snapshot'

/**
 * Every model's 3D drawing lives on our server and comes to the phone when
 * somebody has that car, about 200 KB each. It is kept, so it is there with no
 * signal. Until it arrives, and for a model not drawn yet, the plain drawing of
 * its shape stands in.
 */
type Index = Record<string, string>

const useIndex = () =>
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
  const part = new File(folder(), `${name}.part`)
  if (part.exists) part.delete()
  await File.downloadFileAsync(`${env.apiUrl}/cars/${name}`, part)
  part.move(new File(folder(), name))
  return new File(folder(), name)
}

const loaded = new Map<string, Model>()
const loading = new Map<string, Promise<Model>>()

function loadCar(look: string, version: string): Promise<Model> {
  const key = `${look}.${version}`
  let work = loading.get(key)
  if (!work) {
    work = (async () => {
      const [mesh, picture] = await Promise.all([
        fetchFile(`${key}.kcar`),
        fetchFile(`${key}.webp`),
      ])
      const model = await prepare(mesh.uri, picture.uri)
      loaded.set(key, model)
      return model
    })()
    loading.set(key, work)
    // A failure is tried again next time, and not remembered as the answer.
    work.catch(() => loading.delete(key))
  }
  return work
}

/** The 3D drawing of a model, or null while there is none to show. */
export function useCar(look: string | null | undefined): { model: Model; version: string } | null {
  const { data: index } = useIndex()
  const version = (look && index?.[look]) || null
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

interface Picture {
  name: string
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
): { uri: string; aspect: number } | null {
  const key = `${look}:${paint}`
  const kept = pictures.useValue(key)
  const file = kept ? new File(Paths.cache, kept.name) : null
  const there = file?.exists ?? false
  const car = useCar(there ? null : look)
  useEffect(() => {
    if (!car || !look || there) return
    snapshot(car.model, `${look}.${car.version}`, paint, 900)
      .then((uri) =>
        pictures.set(key, {
          name: decodeURIComponent(uri.split('/').pop() ?? ''),
          aspect: (car.model.length * 0.94) / car.model.height,
        }),
      )
      .catch((error) => reportError(error, { where: 'car picture', look }))
  }, [car, look, paint, there, key])
  return kept && file && there ? { uri: file.uri, aspect: kept.aspect } : null
}
