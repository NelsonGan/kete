import { cleanup } from './cleanup.ts'
import type { Env } from './env.ts'
import { fuelPrices } from './fuel-prices.ts'
import { places } from './places.ts'
import { forecast } from './weather.ts'

const jobs = { 'fuel-prices': fuelPrices, places, forecast, cleanup }
type Job = keyof typeof jobs
// Cloudflare uses UTC. Wednesday's window is 17:30 through 23:30 in Malaysia.
export const schedule: Record<string, Job> = {
  '30 9-15 * * WED': 'fuel-prices',
  '5 16 * * *': 'fuel-prices',
  '15 18 * * SAT': 'places',
  '45 19 * * *': 'cleanup',
  '20 0,6,12,18 * * *': 'forecast',
}

async function run(job: Job, env: Env) {
  const result = await jobs[job](env)
  console.log(job, result)
  return result
}

async function authorized(request: Request, token: string) {
  const encoder = new TextEncoder()
  const digest = (value: string) => crypto.subtle.digest('SHA-256', encoder.encode(value))
  const [given, expected] = await Promise.all([
    digest(request.headers.get('authorization') ?? ''),
    digest(`Bearer ${token}`),
  ])
  return crypto.subtle.timingSafeEqual(given, expected)
}

export default {
  async scheduled(controller, env) {
    const job = schedule[controller.cron]
    if (!job) throw new Error('Unknown cron')
    await run(job, env)
  },
  async fetch(request, env) {
    const job = /^\/run\/([a-z-]+)$/.exec(new URL(request.url).pathname)?.[1]
    if (request.method !== 'POST' || !job || !Object.hasOwn(jobs, job) || !env.JOBS_TOKEN)
      return new Response(null, { status: 404 })
    if (!(await authorized(request, env.JOBS_TOKEN))) return new Response(null, { status: 401 })
    return Response.json(await run(job as Job, env))
  },
} satisfies ExportedHandler<Env>
