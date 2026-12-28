import { shareArrived } from '@/features/share-in/arrived'
import { joinCodeIn, rememberJoin } from '@/lib/pending-join'

/** Every link into the app passes here first, before there is a screen to show it. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  // A shared receipt opens the app this way. `useSharedIn` picks the file up.
  if (path.includes('expo-sharing')) {
    shareArrived()
    return '/'
  }
  // `kete://join/x` arrives with "join" as its host, so the slash is put back.
  const code = joinCodeIn(path.replace('://', ':///'))
  if (!code) return path
  rememberJoin(code)
  return '/'
}
