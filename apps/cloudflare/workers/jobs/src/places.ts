import { cellOf, POI_KINDS, type Poi, type PoiKind } from '@kete/shared'
import { chargers } from './chargers.ts'
import type { Env } from './env.ts'
import { overpass } from './overpass.ts'
import { toPoi } from './poi.ts'

export async function refresh(
  db: D1Database,
  kind: PoiKind,
  source: 'osm' | 'ocm',
  places: Poi[],
  seen: number,
) {
  const pattern = source === 'osm' ? '[nwr]*' : 'o*'
  const count = await db
    .prepare('SELECT count(*) AS total FROM place WHERE kind=? AND id GLOB ?')
    .bind(kind, pattern)
    .first<number>('total')
  const unique = [...new Map(places.map((p) => [p.id, p])).values()]
  // Nine places fit under D1's 100 bound parameters per statement.
  const batch: D1PreparedStatement[] = []
  for (let i = 0; i < unique.length; i += 9) {
    const group = unique.slice(i, i + 9)
    batch.push(
      db
        .prepare(`INSERT INTO place (id,kind,brand,name,lat,lon,cell,street,city,tags,seen_at)
          VALUES ${group.map(() => '(?,?,?,?,?,?,?,?,?,?,?)').join(',')}
          ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,brand=excluded.brand,name=excluded.name,
          lat=excluded.lat,lon=excluded.lon,cell=excluded.cell,street=excluded.street,city=excluded.city,
          tags=excluded.tags,seen_at=excluded.seen_at WHERE place.seen_at<=excluded.seen_at`)
        .bind(
          ...group.flatMap((p) => [
            p.id,
            kind,
            p.brand,
            p.name,
            p.lat,
            p.lon,
            cellOf(p.lat, p.lon),
            p.street,
            p.city,
            JSON.stringify(p.tags),
            seen,
          ]),
        ),
    )
    if (batch.length === 40) await db.batch(batch.splice(0))
  }
  if (batch.length) await db.batch(batch)
  if (!unique.length || unique.length * 10 < (count ?? 0) * 7) {
    console.warn('Keeping unseen places', kind, source, unique.length, count)
  } else {
    await db
      .prepare('DELETE FROM place WHERE kind=? AND id GLOB ? AND seen_at<?')
      .bind(kind, pattern, seen)
      .run()
  }
  return unique.length
}

export async function places({ PLACES, OPEN_CHARGE_MAP_KEY }: Env) {
  const seen = Date.now()
  const counts: Partial<Record<PoiKind | 'ocm', number | null>> = {}
  async function update(kind: PoiKind) {
    try {
      const rows = (await overpass(kind)).map((e) => toPoi(kind, e)).filter((p) => p !== null)
      counts[kind] = await refresh(PLACES, kind, 'osm', rows, seen)
    } catch (error) {
      console.error(kind, error)
      counts[kind] = null
    }
    if (kind === 'charge' && OPEN_CHARGE_MAP_KEY) {
      try {
        const extra = await chargers(OPEN_CHARGE_MAP_KEY, PLACES)
        counts.ocm = await refresh(PLACES, kind, 'ocm', extra, seen)
      } catch (error) {
        console.error('ocm', error)
        counts.ocm = null
      }
    }
  }
  // Public Overpass servers typically allow two concurrent queries per client.
  const pending = [...POI_KINDS]
  async function next() {
    for (let kind = pending.shift(); kind; kind = pending.shift()) await update(kind)
  }
  await Promise.all([next(), next()])
  if (Object.values(counts).every((value) => value === null))
    throw new Error('All place sources failed')
  return counts
}
