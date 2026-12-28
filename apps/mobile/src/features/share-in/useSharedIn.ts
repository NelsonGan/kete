import { File, Paths } from 'expo-file-system'
import { useRouter } from 'expo-router'
import { getSharedPayloads, useIncomingShare } from 'expo-sharing'
import { useEffect } from 'react'
import { reportError } from '@/lib/errors'
import { onShareArrived } from './arrived'

let waiting: { uri: string; pdf: boolean } | null = null
/** The receipt another app sent, taken once by the screen that reads that sort. */
export function takeShared(sort: 'picture' | 'any'): { uri: string; pdf: boolean } | null {
  if (sort === 'picture' && waiting?.pdf) return null
  const file = waiting
  waiting = null
  return file
}

export const forgetShared = () => {
  waiting = null
}

/**
 * Asked once as the app starts, because the hook below throws while drawing in a
 * build without the shared folder, such as an unsigned one. It never changes
 * while the app runs, so choosing a hook by it is safe.
 */
const available = (() => {
  try {
    getSharedPayloads()
    return true
  } catch {
    return false
  }
})()

/**
 * A receipt sent to Kete from another app's share button, such as Setel or
 * Touch 'n Go. A picture goes to the same scanner as the camera. A PDF is kept
 * with the papers, because the scanner only reads pictures.
 */
export const useSharedIn: () => void = available ? useShares : () => undefined

function useShares(): void {
  const router = useRouter()
  const { resolvedSharedPayloads, clearSharedPayloads, refreshSharePayloads } = useIncomingShare()
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    // Expo only looks when the app comes to the front, which is before an app that
    // was already open has its file. The wait lets the link itself land first.
    const stop = onShareArrived(() => {
      clearTimeout(timer)
      timer = setTimeout(() => void refreshSharePayloads(), 500)
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [refreshSharePayloads])
  useEffect(() => {
    const payload = resolvedSharedPayloads.find((p) => p.contentUri)
    if (!payload?.contentUri) return
    try {
      const pdf = payload.contentMimeType === 'application/pdf'
      const image = payload.contentType === 'image' || payload.contentMimeType?.startsWith('image/')
      if (pdf || image) {
        // The system may clear the shared copy, and so does the next line.
        const mine = new File(Paths.cache, `shared-${Date.now()}`)
        new File(payload.contentUri).copy(mine)
        waiting = { uri: mine.uri, pdf }
        router.push(pdf ? '/glovebox/new?type=receipt' : '/scan')
      }
    } catch (error) {
      reportError(error, { where: 'shared in' })
    }
    clearSharedPayloads()
  }, [resolvedSharedPayloads, clearSharedPayloads, router])
}
