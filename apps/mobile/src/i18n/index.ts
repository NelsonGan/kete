import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import { en } from './en'
import { currentLanguage, onLanguageChange } from './language'
import { ms } from './ms'
import { withOnes } from './ones'
import { zh } from './zh'

// Ready before the first component asks for a word: everything is in the bundle,
// so nothing here waits.
void i18next.use(initReactI18next).init({
  lng: currentLanguage(),
  fallbackLng: 'en',
  resources: {
    en: { translation: en },
    ms: { translation: withOnes(ms) },
    zh: { translation: withOnes(zh) },
  },
  interpolation: { escapeValue: false },
  returnNull: false,
})
onLanguageChange(() => void i18next.changeLanguage(currentLanguage()))

export {
  chooseLanguage,
  currentLanguage,
  LANGUAGES,
  type Language,
  useLanguage,
} from './language'
export { i18next }
