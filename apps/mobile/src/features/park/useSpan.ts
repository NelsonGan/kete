import { useTranslation } from 'react-i18next'

/** `45 min`, `2 h`, `1 h 12 min`. */
export function useSpan() {
  const { t } = useTranslation()
  return (ms: number): string => {
    const total = Math.max(0, Math.round(ms / 60_000))
    const hours = Math.floor(total / 60)
    const minutes = total % 60
    if (!hours) return t('park.minutes', { count: minutes })
    return minutes ? t('park.hoursMinutes', { hours, minutes }) : t('park.hours', { hours })
  }
}
