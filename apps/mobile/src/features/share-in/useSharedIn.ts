import { File, Paths } from 'expo-file-system'
import { useRouter } from 'expo-router'
import { getSharedPayloads, useIncomingShare } from 'expo-sharing'
import { useEffect } from 'react'
import { reportError } from '@/lib/errors'

let waiting: { uri: string; pdf: boolean } | null = null
/** The receipt another app sent, taken once by the screen that reads it. */
export function takeShared(): { uri: string; pdf: boolean } | null {
  const file = waiting
  waiting = null
  return file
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
  const { resolvedSharedPayloads, clearSharedPayloads } = useIncomingShare()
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
