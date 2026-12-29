import { DISCORD_INVITE, SUPPORT_EMAIL } from '@kete/shared'
import * as Linking from 'expo-linking'
import { useTranslation } from 'react-i18next'
import { Button, Card, DISCORD_LOGO, Row, Rows, Sheet, Text, Tile, useToast } from '@/ui'

/** Where to report a bug, suggest a feature or ask: Discord, or an email for private things. */
export function HelpSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  // Closes first: a toast is drawn under a sheet.
  const go = (url: string, failed: string) => {
    onClose()
    Linking.openURL(url).catch(() => toast({ title: failed, icon: 'warning-circle-fill' }))
  }
  const discord = () => go(DISCORD_INVITE, t('help.discordFailed'))
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('settings.help')}
      footer={
        <>
          <Button title={t('help.discord')} logo={DISCORD_LOGO} onPress={discord} />
          <Button
            look="quiet"
            title={t('help.email')}
            onPress={() =>
              go(`mailto:${SUPPORT_EMAIL}`, t('help.emailFailed', { email: SUPPORT_EMAIL }))
            }
          />
        </>
      }
    >
      <Card className="py-1.5">
        <Rows>
          <Row
            start={<Tile icon="bug-fill" />}
            title={t('help.bug')}
            titleLines={2}
            chevron
            onPress={discord}
          />
          <Row
            start={<Tile icon="lightbulb-fill" />}
            title={t('help.idea')}
            titleLines={2}
            chevron
            onPress={discord}
          />
          <Row
            start={<Tile icon="chat-circle-fill" />}
            title={t('help.ask')}
            titleLines={2}
            chevron
            onPress={discord}
          />
        </Rows>
      </Card>
      <Text variant="support" tone="ink2">
        {t('help.shared')}
      </Text>
    </Sheet>
  )
}
