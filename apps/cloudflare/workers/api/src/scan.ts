import { careJobs } from '@kete/data'
import { dateOf, EMPTY_SCAN, normaliseScan, type ScanResult } from '@kete/shared'
import { returnScan, takeScan, type Usage } from './billing.ts'
import type { Env } from './env.ts'
import { HttpError, readBytes, sniffMime } from './http.ts'
import type { User } from './session.ts'

/**
 * Reads a photo of anything to do with a vehicle: a pump, an odometer, a
 * charger's screen, a receipt, a road tax slip.
 *
 * With an OpenRouter key the photo goes to Claude Haiku first, as in RiceCal.
 * Without one, or when that fails, Cloudflare's own Workers AI reads it, which
 * needs no key and never leaves this account. What the model says is only ever
 * a suggestion: `normaliseScan` checks it, and the driver confirms it.
 */
const MAX_BYTES = 6 * 1024 * 1024
const TIMEOUT_MS = 22_000
const MAX_TOKENS = 900

const ITEMS = careJobs.map((job) => job.id).join(', ')

/** The part that never changes, so a provider can cache it. Today's date goes last. */
const PROMPT = `You read photos taken by drivers in Malaysia. Answer with ONE minified JSON object and nothing else: no prose, no markdown.

First decide "kind":
- "pump": a petrol pump display. Usually three rows of seven-segment digits: the amount in RM, litres, and RM per litre. The amount is the largest number. A decimal point can be faint: price per litre is between 1.00 and 6.00, and amount = litres x price.
- "odometer": a dashboard or instrument cluster. Read the total distance (ODO), a whole number of kilometres. Never the trip meter (TRIP A, TRIP B, usually smaller, often with one decimal), the speed, the clock, the temperature or the range left.
- "charger": an EV charger screen, a charging app or a charging receipt.
- "receipt": any other receipt or invoice for a vehicle: petrol, a workshop, tyres, a car wash, parking, toll, road tax or insurance.
- "document": a road tax slip (cukai jalan, LKM), vehicle grant (geran, VOC), driving licence (lesen memandu), insurance cover note or warranty, with an expiry date rather than a purchase.
- "unclear": anything else, or too blurred or dark to read.

Keys. Leave out any you cannot read. Never guess a digit.
kind; amount_rm (the total paid, after discounts and tax); litres; price_per_litre_rm; grade ("95", "97" or "diesel"); odometer_km; energy_kwh; battery_from_percent; battery_to_percent; minutes; charge_type ("dc" for 25 kW and above, otherwise "ac"); entry_kind (for a receipt: "fuel", "charge", "care" for workshop, parts and tyres, "wash", "toll", "parking", "cover" for road tax or insurance, "other"); merchant (the business name as printed, without the company registration number or SDN BHD); brand (petronas, shell, petron, bhp, caltex, five, gentari, chargev, jomcharge, tnb, tesla); date (YYYY-MM-DD; Malaysian dates are day first); lines (only for a workshop, parts or tyre receipt: up to 25 of {"name": as printed, "item": one of [${ITEMS}] or null, "cost_rm": number}; labour, "upah" and tax are lines with item null); document_type ("road_tax", "insurance", "licence", "grant", "warranty", "other"); expiry_date (YYYY-MM-DD; "tarikh tamat", "tamat tempoh", "valid until", the later of two dates in a period); plate (the registration number, such as VJY 4827); insurer.

Numbers are plain JSON numbers without RM, commas or units.`

interface ChatResult {
  error?: unknown
  choices?: { error?: unknown; message?: { content?: unknown } }[]
  response?: unknown
}

const textOf = (result: ChatResult | null): string => {
  const choice = result?.choices?.[0]
  const content = choice?.message?.content ?? result?.response
  // A provider can report its own failure with a 200.
  if (result?.error || choice?.error || content === undefined || content === null) {
    throw new Error('no answer')
  }
  return typeof content === 'string' ? content : JSON.stringify(content)
}

/** The JSON object in an answer, with or without words or a code fence around it. */
function parseAnswer(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8_192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8_192))
  }
  return btoa(binary)
}

async function askOpenRouter(env: Env, image: string, today: string): Promise<string> {
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: env.OPENROUTER_MODEL || 'anthropic/claude-haiku-5.5',
      max_tokens: MAX_TOKENS,
      // No temperature: Claude Haiku 5.5 does not take one.
      reasoning: { enabled: false },
      // Only who the app and the privacy policy name. When it fails, Workers AI reads it.
      provider: { only: ['anthropic'], allow_fallbacks: false },
      messages: [
        {
          role: 'system',
          content: [
            { type: 'text', text: PROMPT, cache_control: { type: 'ephemeral', ttl: '1h' } },
          ],
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: `Today is ${today}.` },
            { type: 'image_url', image_url: { url: image } },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`openrouter ${response.status}`)
  return textOf((await response.json()) as ChatResult)
}

async function askWorkersAi(env: Env, image: string, today: string): Promise<string> {
  if (!env.AI) throw new Error('workers ai is not bound')
  let timer: ReturnType<typeof setTimeout> | undefined
  // The binding takes no abort signal and its queue can hold a request for a
  // long time, so the wait is bounded here.
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('workers ai timed out')), TIMEOUT_MS)
  })
  try {
    const run = env.AI.run as unknown as (model: string, input: unknown) => Promise<ChatResult>
    const result = await Promise.race([
      run.call(env.AI, env.WORKERS_AI_MODEL, {
        messages: [
          { role: 'system', content: PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: `Today is ${today}.` },
              { type: 'image_url', image_url: { url: image } },
            ],
          },
        ],
        max_tokens: MAX_TOKENS,
        temperature: 0,
        // Reading digits needs no reasoning, and thinking spends the whole budget.
        chat_template_kwargs: { enable_thinking: false },
      }),
      late,
    ])
    return textOf(result)
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

/** An answer nobody can use is an unclear photo. Only when no model answered does this fail. */
async function readPhoto(env: Env, bytes: Uint8Array, mime: string): Promise<ScanResult> {
  const image = `data:${mime};base64,${toBase64(bytes)}`
  const today = dateOf(Date.now())
  const readers = [
    ...(env.OPENROUTER_API_KEY ? [askOpenRouter] : []),
    ...(env.AI ? [askWorkersAi] : []),
  ]
  let answered = false
  for (const ask of readers) {
    try {
      const text = await ask(env, image, today)
      answered = true
      const raw = parseAnswer(text)
      if (raw === null) throw new Error('no JSON in the answer')
      // "I cannot read this" is an answer. Only a reader that fails is asked round.
      return normaliseScan(raw)
    } catch (error) {
      // Never the answer itself: it can hold somebody's name or plate.
      console.error('[kete-api] photo reader failed', error instanceof Error ? error.message : '?')
    }
  }
  if (answered) return { ...EMPTY_SCAN }
  throw new HttpError(503, 'reader_unavailable')
}

export async function scan(
  request: Request,
  env: Env,
  user: User,
): Promise<{ result: ScanResult; scans: Usage }> {
  if (env.SCAN_LIMITER && !(await env.SCAN_LIMITER.limit({ key: user.id })).success) {
    throw new HttpError(429, 'slow_down')
  }
  const bytes = await readBytes(request, MAX_BYTES)
  const mime = sniffMime(bytes)
  if (!mime?.startsWith('image/')) throw new HttpError(415, 'unsupported_type')
  const { period, ...scans } = await takeScan(env, user)
  let result: ScanResult
  try {
    result = await readPhoto(env, bytes, mime)
  } catch (error) {
    await returnScan(env, user, period, false)
    throw error
  }
  if (result.kind === 'unclear' && (await returnScan(env, user, period, true))) scans.used -= 1
  return { result, scans }
}
