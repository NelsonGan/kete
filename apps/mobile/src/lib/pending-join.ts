import { createMMKV } from 'react-native-mmkv'

/**
 * An invite opened before signing in. Kept here so that it is still waiting on
 * the other side of the sign-in screens, instead of being lost with the link.
 */
const storage = createMMKV({ id: 'kete-join' })
const KEY = 'code'
/** Stays after the code is taken, so that it is still known after a restart. */
const CAME = 'came'

let listener: (() => void) | null = null

export function rememberJoin(code: string): void {
  storage.set(KEY, code)
  storage.set(CAME, true)
  listener?.()
}
/** For somebody signed in with the app already open, who gets no fresh start to find it at. */
export function onJoin(listen: () => void): () => void {
  listener = listen
  return () => {
    if (listener === listen) listener = null
  }
}
/** Whether this account, or whoever is about to sign in, opened an invite. */
export const cameByInvite = (): boolean => storage.contains(CAME) || storage.contains(KEY)
/** Once that has been acted on, or the account has left. */
export const forgetInvited = (): void => void storage.remove(CAME)
export const joinWaiting = (): boolean => storage.contains(KEY)
export function takeJoin(): string | null {
  const code = storage.getString(KEY) ?? null
  storage.remove(KEY)
  return code
}
export const joinCodeIn = (path: string): string | null =>
  /\/join\/([A-Za-z0-9_-]{20})(?:[/?#]|$)/.exec(path)?.[1] ?? null
