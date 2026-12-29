import type { EntryKind } from '@kete/shared'
import { useRouter } from 'expo-router'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast } from '@/ui'

/** Kinds whose receipt says something the form did not: km/L, the quota, the next service. */
const TELLS: readonly EntryKind[] = ['fuel', 'charge', 'care', 'cover']

/**
 * Where a form goes once saved: back to what was being edited, on to the receipt when
 * it has something to tell, or straight back for a toll or a wash.
 */
export function useFinish(editing: boolean) {
  const router = useRouter()
  const { t } = useTranslation()
  const toast = useToast()
  return useCallback(
    ({ id, kind }: { id: string; kind: EntryKind }) => {
      if (editing) router.back()
      else if (TELLS.includes(kind)) {
        router.replace({ pathname: '/entry/[id]', params: { id, fresh: '1' } })
      } else {
        if (router.canGoBack()) router.back()
        else router.replace('/')
        toast({
          title: t('saved'),
          action: {
            title: t('view'),
            onPress: () => router.push({ pathname: '/entry/[id]', params: { id } }),
          },
        })
      }
    },
    [router, editing, t, toast],
  )
}
