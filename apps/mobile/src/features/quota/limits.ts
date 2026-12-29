import { useTranslation } from 'react-i18next'
import { useReference } from '@/data'
import { today } from '@/lib/dates'

/** The monthly quotas there are. Null is the ordinary one, which follows the rules as they change. */
export function useLimits(): { ml: number | null; title: string }[] {
  const { t } = useTranslation()
  const { budi95 } = useReference().reference
  const ordinary = budi95.quota
    .filter((q) => q.from <= today())
    .reduce((a, b) => (a.from > b.from ? a : b)).litres
  return [
    { ml: null, title: t('quota.ordinary', { litres: ordinary }) },
    ...budi95.eHailing
      .filter((litres) => litres > ordinary)
      .map((litres) => ({ ml: litres * 1000, title: t('quota.eHailing', { litres }) })),
    {
      ml: budi95.dieselPickup * 1000,
      title: t('quota.pickup', { litres: budi95.dieselPickup }),
    },
  ]
}
