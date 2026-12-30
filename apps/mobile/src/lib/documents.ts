import * as Linking from 'expo-linking'
import i18next from 'i18next'

/** Opens one of kete.my's documents, in the language the app is in. */
export const openDocument = (name: 'privacy' | 'terms'): void =>
  void Linking.openURL(`https://kete.my/${i18next.language}/${name}/`).catch(() => undefined)
