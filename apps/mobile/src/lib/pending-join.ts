import { createMMKV } from 'react-native-mmkv'

/**
 * An invite opened before signing in. Kept here so that it is still waiting on
 * the other side of the sign-in screens, instead of being lost with the link.
 */
const storage = createMMKV({ id: 'kete-join' })
const KEY = 'code'

export const rememberJoin = (code: string) => storage.set(KEY, code)
export function takeJoin(): string | null {
  const code = storage.getString(KEY) ?? null
  storage.remove(KEY)
  return code
}
export const joinCodeIn = (path: string): string | null =>
  /\/join\/([A-Za-z0-9_-]{20})(?:[/?#]|$)/.exec(path)?.[1] ?? null
