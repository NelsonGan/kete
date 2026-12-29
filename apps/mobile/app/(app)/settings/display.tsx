import { useTranslation } from 'react-i18next'
import { api } from '@/data/api'
import { chooseLanguage, LANGUAGES, useLanguage } from '@/i18n'
import { reportError } from '@/lib/errors'
import { type ThemeChoice, useTheme } from '@/theme'
import { Screen, Section, Segmented, TopBar } from '@/ui'

/** The app's language, and whether it is day or night in it. */
export default function Display() {
  const { t } = useTranslation()
  const { choice, setChoice } = useTheme()
  const language = useLanguage()
  const pickLanguage = (next: (typeof LANGUAGES)[number]) => {
    chooseLanguage(next)
    api('/v1/account', { method: 'PATCH', json: { language: next } }).catch((error) =>
      reportError(error, { where: 'save language' }),
    )
  }
  return (
    <Screen bar={<TopBar title={t('settings.display')} />} className="gap-4">
      <Section title={t('settings.language')}>
        <Segmented
          value={language}
          onChange={pickLanguage}
          options={LANGUAGES.map((l) => ({ value: l, title: t(`settings.languages.${l}`) }))}
        />
      </Section>
      <Section title={t('settings.look')}>
        <Segmented<ThemeChoice>
          value={choice}
          onChange={setChoice}
          options={[
            { value: 'system', title: t('settings.looks.system') },
            { value: 'light', title: t('settings.looks.light'), icon: 'sun-fill' },
            { value: 'dark', title: t('settings.looks.dark'), icon: 'moon-stars-fill' },
          ]}
        />
      </Section>
    </Screen>
  )
}
