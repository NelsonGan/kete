import type { DocumentType, EntryKind, PoiKind } from '@kete/shared'
import type { SetupStep } from '@/features/setup/steps'
import type { ProFrom } from './pro'

/** Where notifications were offered. */
export type AskedAt =
  'setup' | 'offer' | 'settings' | 'prices' | 'parking' | 'cover' | 'charging' | 'trial'

/**
 * Everything Kete measures, and nothing else: `track` takes no other name.
 *
 * No plate, place, amount, litre, name or address is ever a property. What somebody
 * did is enough to see what is used, and the rest is theirs. The list in README.md
 * is checked against the calls.
 *
 * A seam with no native imports, silent until `posthog.ts` gives it somewhere to send.
 */
interface Events {
  'App Active': {
    vehicles: number
    motorcycles: number
    electric: number
    pro: boolean
    language: string
  }
  'Signed In': { method: 'apple' | 'google' | 'email' }
  'Setup Step': { step: SetupStep | 'welcome' }
  'Setup Finished': { vehicles: number; tracks: string }
  'Vehicle Added': { kind: 'car' | 'motorcycle'; power: string; from_list: boolean; nth: number }
  'Entry Logged': {
    kind: EntryKind
    how: 'form' | 'photo' | 'said' | 'again'
    read_odometer: boolean
  }
  'Photo Read': { outcome: 'read' | 'unclear' | 'offline' | 'limit' | 'failed' }
  'Paper Added': { type: DocumentType }
  'Place Opened': { kind: PoiKind }
  Shared: { what: 'picture' | 'pdf' | 'spreadsheet' | 'invite' }
  'Reminders Answered': { allowed: boolean; where: AskedAt }
  /** Without `pro` when neither the account nor the garage has arrived yet. */
  'Pro Viewed': { pro?: boolean; from: ProFrom }
  'Purchase Started': { plan: string; trial_offered: boolean; from: ProFrom }
  'Purchase Finished': {
    plan: string
    trial_offered: boolean
    from: ProFrom
    outcome: 'done' | 'cancelled' | 'pending' | 'unconfirmed' | 'failed'
  }
  'Purchase Restored': { outcome: 'done' | 'nothing' | 'unconfirmed' | 'failed' }
  'Account Deleted': Record<string, never>
}

interface Sink {
  track(event: string, properties: Record<string, unknown>): void
  identify(userId: string): void
  forget(): void
}

let sink: Sink | null = null
export const setSink = (next: Sink | null): void => {
  sink = next
}

export function track<E extends keyof Events>(event: E, properties: Events[E]): void {
  sink?.track(event, properties)
}
/** Ties what follows to an account, by its id alone. */
export const identify = (userId: string): void => sink?.identify(userId)
export const forgetWho = (): void => sink?.forget()
