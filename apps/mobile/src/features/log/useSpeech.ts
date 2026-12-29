import {
  ExpoSpeechRecognitionModule as Speech,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition'
import { useCallback, useState } from 'react'
import { Platform } from 'react-native'
import { currentLanguage, type Language } from '@/i18n'
import { reportError } from '@/lib/errors'

/**
 * Neither phone knows Malaysian Mandarin, and an iPhone refuses to listen in Malaysian
 * English, so those borrow the nearest there is.
 */
const VOICES: Record<Language, string> = {
  en: Platform.OS === 'ios' ? 'en-SG' : 'en-MY',
  ms: 'ms-MY',
  zh: 'zh-CN',
}

/**
 * What the driver says, as words. The phone's own recogniser does it, so there is
 * nothing to pay for and nothing of ours to send a voice to.
 */
export function useSpeech(
  onWords: (words: string, final: boolean) => void,
  /** It could not listen, and not because nobody spoke. */
  onFail: () => void,
) {
  const [listening, setListening] = useState(false)
  useSpeechRecognitionEvent('start', () => setListening(true))
  useSpeechRecognitionEvent('end', () => setListening(false))
  useSpeechRecognitionEvent('error', (event) => {
    setListening(false)
    if (event.error !== 'no-speech' && event.error !== 'aborted') {
      reportError(new Error(event.message), { where: 'speech', code: event.error })
      onFail()
    }
  })
  useSpeechRecognitionEvent('result', (event) => {
    const words = event.results[0]?.transcript
    if (words) onWords(words, event.isFinal)
  })

  const start = useCallback(async (): Promise<boolean> => {
    const { granted } = await Speech.requestPermissionsAsync()
    if (!granted) return false
    Speech.start({
      lang: VOICES[currentLanguage()],
      interimResults: true,
      continuous: false,
      maxAlternatives: 1,
      contextualStrings: [
        'RM',
        'full tank',
        'RON95',
        'RON97',
        'Petronas',
        'Petron',
        'Caltex',
        'snow wash',
        'minyak hitam',
        '打油',
        '黑油',
      ],
    })
    return true
  }, [])
  return { listening, start, stop: () => Speech.stop() }
}
