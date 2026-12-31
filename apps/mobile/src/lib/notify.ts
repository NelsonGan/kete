import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import { type AskedAt, track } from './analytics'
import { reportError } from './errors'

/**
 * Notifications, all of them made on the phone. Kete has no push server: nothing
 * it says depends on anything the phone cannot work out by itself.
 */
const CHANNEL = 'reminders'

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
})

export type NotifyState = 'allowed' | 'ask' | 'refused'

export async function notifyState(): Promise<NotifyState> {
  const { granted, canAskAgain, status } = await Notifications.getPermissionsAsync()
  if (granted) return 'allowed'
  return status === 'undetermined' || canAskAgain ? 'ask' : 'refused'
}

export async function askToNotify(where: AskedAt): Promise<boolean> {
  await channel()
  // A phone that was refused for good answers at once, and nobody was asked.
  const asks = (await notifyState()) === 'ask'
  const allowed = (await Notifications.requestPermissionsAsync()).granted
  if (asks) track('Reminders Answered', { allowed, where })
  return allowed
}

/** Android files every notification under a channel, and asks nothing until there is one. */
async function channel(name = 'Kete'): Promise<void> {
  if (Platform.OS !== 'android') return
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name,
    importance: Notifications.AndroidImportance.DEFAULT,
  })
}

export interface Message {
  /** The same id replaces the one before it. */
  id: string
  title: string
  body: string
  /** The screen a tap opens. */
  url: string
  at: number
}

const PLANNED = 'plan:'

async function schedule(message: Message): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: message.id,
    content: { title: message.title, body: message.body, data: { url: message.url } },
    trigger:
      message.at <= Date.now()
        ? Platform.OS === 'android'
          ? { channelId: CHANNEL }
          : null
        : {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: message.at,
            channelId: CHANNEL,
          },
  })
}

/** One message, now or at a moment, for something the driver just asked for. */
export async function notifyAt(message: Message, where: AskedAt): Promise<boolean> {
  try {
    if ((await notifyState()) !== 'allowed' && !(await askToNotify(where))) return false
    await channel()
    await schedule(message)
    return true
  } catch (error) {
    reportError(error, { where: 'notify' })
    return false
  }
}

export const cancelNotice = (id: string) =>
  Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined)

let queue: Promise<void> = Promise.resolve()

/** Replaces the whole plan, leaving alone what the driver asked for by hand. */
export function replacePlan(messages: readonly Message[]): Promise<void> {
  queue = queue.then(async () => {
    try {
      if ((await notifyState()) !== 'allowed') return
      await channel()
      const waiting = await Notifications.getAllScheduledNotificationsAsync()
      await Promise.all(
        waiting
          .filter((n) => n.identifier.startsWith(PLANNED))
          .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
      )
      for (const message of messages) await schedule({ ...message, id: PLANNED + message.id })
    } catch (error) {
      reportError(error, { where: 'plan reminders' })
    }
  })
  return queue
}

export const cancelAll = () =>
  Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined)

/** Calls back with the screen to open when a notification is tapped, including the one that opened the app. */
export function onNoticeTap(open: (url: string) => void): () => void {
  const read = (response: Notifications.NotificationResponse | null) => {
    const url = response?.notification.request.content.data?.url
    if (typeof url === 'string' && url.startsWith('/')) open(url)
  }
  const first = Notifications.getLastNotificationResponse()
  if (first) {
    read(first)
    Notifications.clearLastNotificationResponse()
  }
  const sub = Notifications.addNotificationResponseReceivedListener(read)
  return () => sub.remove()
}
