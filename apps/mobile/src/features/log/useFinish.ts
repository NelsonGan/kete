import { useRouter } from 'expo-router'
import { useCallback } from 'react'

/** Where a form goes once saved: back to what was being edited, or on to the receipt. */
export function useFinish(editing: boolean) {
  const router = useRouter()
  return useCallback(
    (id: string) => {
      if (editing) router.back()
      else router.replace({ pathname: '/entry/[id]', params: { id, fresh: '1' } })
    },
    [router, editing],
  )
}
