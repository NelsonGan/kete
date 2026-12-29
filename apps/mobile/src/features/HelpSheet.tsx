import { DISCORD_INVITE, SUPPORT_EMAIL } from '@kete/shared'
import * as Linking from 'expo-linking'
import { useTranslation } from 'react-i18next'
import { Image, View } from 'react-native'
import { Button, DISCORD_LOGO, Icon, type IconName, Sheet, Text, useToast } from '@/ui'

const REASONS: { key: 'bug' | 'idea' | 'ask'; icon: IconName }[] = [
  { key: 'bug', icon: 'bug-fill' },
  { key: 'idea', icon: 'lightbulb-fill' },
  { key: 'ask', icon: 'chat-circle-fill' },
]

/** Where to report a bug, suggest a feature or ask: Discord, or email for somebody without it. */
export function HelpSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  // Closes first: a toast is drawn under a sheet.
  const go = (url: string, failed: string) => {
    onClose()
    Linking.openURL(url).catch(() => toast({ title: failed, icon: 'warning-circle-fill' }))
  }
  const discord = () => go(DISCORD_INVITE, t('help.failed'))
  const email = () => go(`mailto:${SUPPORT_EMAIL}`, t('help.noMail', { email: SUPPORT_EMAIL }))
  return (
    <Sheet
      open={open}
      onClose={onClose}
      footer={
        <>
          <Button title={t('help.discord')} onPress={discord} />
          <Button look="quiet" title={t('help.email')} onPress={email} />
          <Button look="quiet" title={t('close')} onPress={onClose} />
        </>
      }
    >
      <View className="items-center gap-2 pt-2">
        <Image
          source={DISCORD_LOGO}
          accessible={false}
          style={{ width: 68, height: 68, borderRadius: 20, marginBottom: 6 }}
        />
        <Text variant="fact" accessibilityRole="header" style={{ textAlign: 'center' }}>
          {t('help.title')}
        </Text>
        <Text variant="support" tone="ink2" style={{ textAlign: 'center' }}>
          {t('help.body')}
        </Text>
      </View>
      <View className="gap-4 py-3">
        {REASONS.map(({ key, icon }) => (
          <View key={key} className="flex-row items-center gap-3">
            <Icon name={icon} size={24} />
            <Text variant="label" style={{ flex: 1 }}>
              {t(`help.${key}`)}
            </Text>
          </View>
        ))}
      </View>
    </Sheet>
  )
}
