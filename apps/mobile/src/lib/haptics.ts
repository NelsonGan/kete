import * as Haptics from 'expo-haptics'

/**
 * The four things the phone says without words. A tick for each ringgit on the
 * ruler, a firmer one every ten, a knock when a button takes, and one long "done".
 * A phone without a motor rejects, which is not worth telling anybody.
 */
const quiet = (promise: Promise<void>) => void promise.catch(() => undefined)

export const haptic = {
  tick: () => quiet(Haptics.selectionAsync()),
  firm: () => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  tap: () => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  done: () => quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warn: () => quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
}
