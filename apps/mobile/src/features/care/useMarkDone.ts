import type { Entry, Vehicle } from '@kete/shared'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { blankEntry, useActions } from '@/data'
import { useWords } from '@/features/words'
import { useToast } from '@/ui'

/** One tap for a small job done at home: logged now, with a way to take it back. */
export function useMarkDone() {
  const { t } = useTranslation()
  const words = useWords()
  const toast = useToast()
  const { write, saveEntry } = useActions()
  return useCallback(
    (vehicle: Vehicle, item: string) => {
      const entry: Entry = {
        ...blankEntry(vehicle, null),
        kind: 'care',
        detail: { items: [{ id: item }], by: 'me' },
      }
      saveEntry(entry, [], 'again')
      toast({
        title: t('care.doneToast', { job: words.job(item) }),
        action: {
          title: t('undo'),
          onPress: () =>
            write({ table: 'entry', del: { id: entry.id, garage_id: entry.garage_id } }),
        },
      })
    },
    [saveEntry, write, toast, t, words],
  )
}
