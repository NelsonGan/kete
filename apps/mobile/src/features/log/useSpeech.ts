import {
  ExpoSpeechRecognitionModule as Speech,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition'
import { useCallback, useState } from 'react'
import { currentLanguage } from '@/i18n'
import { reportError } from '@/lib/errors'

/**
 * What the driver says, as words. The phone's own recogniser does it, so there is
 * nothing to pay for and nothing of ours to send a voice to.
 */
export function useSpeech(onWords: (words: string, final: boolean) => void) {
  const [listening, setListening] = useState(false)
  useSpeechRecognitionEvent('start', () => setListening(true))
  useSpeechRecognitionEvent('end', () => setListening(false))
  useSpeechRecognitionEvent('error', (event) => {
    setListening(false)
    if (event.error !== 'no-speech' && event.error !== 'aborted') {
      reportError(new Error(event.message), { where: 'speech', code: event.error })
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
      lang: currentLanguage() === 'ms' ? 'ms-MY' : 'en-MY',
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
      ],
    })
    return true
  }, [])
  return { listening, start, stop: () => Speech.stop() }
}
