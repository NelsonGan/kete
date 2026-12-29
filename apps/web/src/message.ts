import { SUPPORT } from './site.ts'

/** What the contact form sends. */
export interface Message {
  name: string
  email: string
  message: string
}
export const LIMITS = { name: 80, email: 160, message: 3000 } as const

const text = (value: unknown, limit: number): string | null => {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  return trimmed && trimmed.length <= limit ? trimmed : null
}

/** More than the longest message there can be, in the characters that take the most room. */
const LONGEST = 40_000

/** The body as text, or null once there is too much of it, whatever its header says. */
export async function readBody(request: Request): Promise<string | null> {
  const decoder = new TextDecoder()
  let read = 0
  let body = ''
  const reader = request.body?.getReader()
  while (reader) {
    const { done, value } = await reader.read()
    if (done) break
    read += value.byteLength
    if (read > LONGEST) {
      await reader.cancel()
      return null
    }
    body += decoder.decode(value, { stream: true })
  }
  return body + decoder.decode()
}

export const isJson = (request: Request): boolean =>
  request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() === 'application/json'

/** Null when anything is missing, too long or not an address that can be answered. */
export function readMessage(body: unknown): Message | null {
  const from = (body ?? {}) as Record<string, unknown>
  // One line: it goes in the subject.
  const name = text(from.name, LIMITS.name)?.replace(/[\s\p{Cc}]+/gu, ' ')
  const email = text(from.email, LIMITS.email)
  const message = text(from.message, LIMITS.message)
  if (!name || !email || !message) return null
  if (!/^[^\s\p{Cc}@<>,;:"()]+@[^\s\p{Cc}@<>,;:"()]+\.[^\s\p{Cc}@<>,;:"()]+$/u.test(email))
    return null
  return { name, email, message }
}

/** From our own address, because only that one can be proved ours. Reply goes to the visitor. */
export const supportEmail = ({ name, email, message }: Message) => ({
  from: { email: SUPPORT, name: 'Kete contact form' },
  to: SUPPORT,
  replyTo: email,
  subject: `Kete contact form: ${name}`,
  text: `${message}\n\n${name}\n${email}`,
})
