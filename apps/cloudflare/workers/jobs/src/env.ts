export interface Env {
  DB: D1Database
  /** The same for everybody: places, prices, the forecast. */
  COMMON: D1Database
  /** Receipts and papers, under `g/<garage>/<id>`. Only to clear out what nobody refers to. */
  MEDIA: R2Bucket
  JOBS_TOKEN?: string
  OPEN_CHARGE_MAP_KEY?: string
}

export async function readJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'poi-refresh/1.0', ...headers },
    signal: AbortSignal.timeout(28000),
  })
  if (!response.ok) throw new Error(`${new URL(url).hostname} returned ${response.status}`)
  return response.json<T>()
}
