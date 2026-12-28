import { PMTiles, type RangeResponse, ResolvedValueCache, type Source, TileType } from 'pmtiles'
import type { Env } from './env.ts'
import { HttpError } from './http.ts'

/**
 * Our own map of Malaysia, cut from OpenStreetMap by Protomaps and kept in R2 as
 * one PMTiles file. No map provider, no key, and nobody else is told what part
 * of the country a driver is looking at.
 */
const FILE = 'malaysia.pmtiles'

class R2Source implements Source {
  readonly #bucket: R2Bucket

  constructor(bucket: R2Bucket) {
    this.#bucket = bucket
  }

  getKey(): string {
    return FILE
  }

  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    const object = await this.#bucket.get(FILE, { range: { offset, length } })
    if (!object) throw new HttpError(503, 'map_unavailable')
    return { data: await object.arrayBuffer(), etag: object.etag }
  }
}

/** Directories read once stay in the isolate, so most tiles cost one read of R2. */
const cache = new ResolvedValueCache(25, undefined, undefined)

export async function tile(env: Env, z: number, x: number, y: number): Promise<Response> {
  if (!env.TILES) throw new HttpError(503, 'map_unavailable')
  if (z > 22 || x >= 2 ** z || y >= 2 ** z) throw new HttpError(404, 'not_found')
  const archive = new PMTiles(new R2Source(env.TILES), cache)
  const header = await archive.getHeader()
  if (header.tileType !== TileType.Mvt) throw new HttpError(503, 'map_unavailable')
  const found = await archive.getZxy(z, x, y)
  const headers = {
    'content-type': 'application/x-protobuf',
    'cache-control': 'public, max-age=604800, stale-while-revalidate=2592000',
    'access-control-allow-origin': '*',
  }
  // Empty sea is an answer too, and one worth remembering.
  if (!found) return new Response(null, { status: 204, headers })
  return new Response(found.data, { headers })
}

/** Label glyphs and icons the map style names, uploaded beside the tiles. */
export async function mapAsset(env: Env, path: string): Promise<Response> {
  if (!env.TILES) throw new HttpError(503, 'map_unavailable')
  if (!/^(fonts|sprites)\/[\w .@/-]+\.(pbf|json|png)$/.test(path) || path.includes('..')) {
    throw new HttpError(404, 'not_found')
  }
  const object = await env.TILES.get(path)
  // A name in Thai or Tamil asks for letters that are not kept. No letters is a
  // valid answer and the rest of the map draws; a 404 is an error in the phone.
  if (!object && path.startsWith('fonts/')) {
    return new Response(new Uint8Array(), {
      headers: {
        'content-type': 'application/x-protobuf',
        'cache-control': 'public, max-age=86400',
        'access-control-allow-origin': '*',
      },
    })
  }
  if (!object) throw new HttpError(404, 'not_found')
  return new Response(object.body, {
    headers: {
      'content-type': object.httpMetadata?.contentType ?? 'application/octet-stream',
      'cache-control': 'public, max-age=2592000, immutable',
      'access-control-allow-origin': '*',
    },
  })
}

/**
 * A vehicle's 3D drawing, or the list of which there are. A drawing's name has
 * its version in it, so it can be kept for good. The list changes.
 */
export async function carFile(env: Env, name: string): Promise<Response> {
  if (!env.TILES) throw new HttpError(503, 'map_unavailable')
  const list = name === 'index.json'
  if (!list && !/^[a-z0-9-]{3,80}\.[a-f0-9]{8}\.(kcar|webp)$/.test(name)) {
    throw new HttpError(404, 'not_found')
  }
  const object = await env.TILES.get(`cars/${name}`)
  if (!object) throw new HttpError(404, 'not_found')
  return new Response(object.body, {
    headers: {
      'content-type': list
        ? 'application/json'
        : name.endsWith('.webp')
          ? 'image/webp'
          : 'application/octet-stream',
      'cache-control': list ? 'public, max-age=3600' : 'public, max-age=31536000, immutable',
      'access-control-allow-origin': '*',
    },
  })
}
