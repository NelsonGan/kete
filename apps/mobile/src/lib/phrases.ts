import { currentLanguage } from '@/i18n/language'

/** Chinese has its own comma, full stop and list mark, and puts no space after them. */
const marks = () =>
  currentLanguage() === 'zh'
    ? { list: '、', comma: '，', stop: '。' }
    : { list: ', ', comma: ', ', stop: '. ' }

/** `Engine oil, Tyres`, or `引擎油、轮胎`. */
export const joinList = (items: string[]): string => items.join(marks().list)
/** `Today, 9:41 am`, or `今天，早上 9:41`. */
export const joinPhrases = (...parts: string[]): string => parts.join(marks().comma)
/** Two sentences written without their full stops. */
export const joinSentences = (...parts: string[]): string => parts.join(marks().stop)
