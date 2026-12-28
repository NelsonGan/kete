import { dateOf, formatRm, type PriceWeek, priceNews } from '@kete/shared'
import * as BackgroundTask from 'expo-background-task'
import * as TaskManager from 'expo-task-manager'
import { api } from '@/data/api'
import { i18next } from '@/i18n'
import { reportError } from '@/lib/errors'
import { notifyAt, notifyState } from '@/lib/notify'
import { createJsonStore } from '@/lib/store'
import { bestAdvice } from '../insights/fill'
import { getChoices } from './choices'

/**
 * Next week's prices, told on the evening they come out.
 *
 * The phone looks a few times a day, whenever it chooses to let us. That is good
 * enough for news that is true from midnight, and it means no push server and no
 * list of everybody's phones.
 */
const TASK = 'kete-prices'
const store = createJsonStore<string | null>('kete-price-news', (v) =>
  typeof v === 'string' ? v : null,
)
const TOLD = 'told'

export async function lookForPrices(): Promise<void> {
  if (!getChoices().prices || (await notifyState()) !== 'allowed') return
  const { prices } = await api<{ prices: PriceWeek[] }>('/v1/reference')
  const news = priceNews(prices, dateOf(Date.now()))
  if (!news || store.get(TOLD) === news.date) return
  const by = Math.abs(news.to - news.from)
  const mine = bestAdvice(prices, dateOf(Date.now()))
  const told = await notifyAt({
    id: 'prices',
    at: 0,
    title: i18next.t(news.to > news.from ? 'push.priceUp' : 'push.priceDown', {
      grade: i18next.t(`grades.${news.grade}`),
      sen: by,
    }),
    body: mine
      ? i18next.t(
          mine.advice.when === 'tonight' ? 'insights.tonightDetail' : 'insights.waitDetail',
          { amount: formatRm(mine.advice.savesSen) },
        )
      : i18next.t('push.priceBody', { from: formatRm(news.from), to: formatRm(news.to) }),
    url: '/prices',
  })
  if (told) store.set(TOLD, news.date)
}

// Has to be defined as the app starts, because the phone may start it only for this.
TaskManager.defineTask(TASK, async () => {
  try {
    await lookForPrices()
    return BackgroundTask.BackgroundTaskResult.Success
  } catch (error) {
    reportError(error, { where: 'price check' })
    return BackgroundTask.BackgroundTaskResult.Failed
  }
})

export async function watchPrices(on: boolean): Promise<void> {
  try {
    const known = await TaskManager.isTaskRegisteredAsync(TASK)
    if (on && !known) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 180 })
    else if (!on && known) await BackgroundTask.unregisterTaskAsync(TASK)
  } catch (error) {
    reportError(error, { where: 'price watch' })
  }
}
