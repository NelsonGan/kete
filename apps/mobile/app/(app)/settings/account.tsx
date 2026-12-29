import * as Clipboard from 'expo-clipboard'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from 'react-native'
import { useSession, useSyncStatus, useUnsentMedia } from '@/data'
import { Card, Icon, ReadField, RoundButton, Row, Rows, Screen, Tile, TopBar, useToast } from '@/ui'

/** Who is signed in, and the two ways to leave. */
export default function Account() {
  const { t } = useTranslation()
  const router = useRouter()
  const toast = useToast()
  const { user, signOut } = useSession()
  const email = user?.email ?? ''
  const photos = useUnsentMedia()
  const waiting = useSyncStatus().waiting + photos.waiting
  const [busy, setBusy] = useState(false)
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(email)
      toast({ title: t('copied') })
    } catch {
      toast({ title: t('somethingWrong'), icon: 'warning-circle-fill' })
    }
  }
  const leave = async () => {
    setBusy(true)
    await signOut()
  }
  const askOut = () =>
    Alert.alert(
      t('settings.signOutTitle'),
      waiting > 0 ? t('settings.signOutWaiting', { count: waiting }) : t('settings.signOutDetail'),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('settings.signOut'),
          style: waiting > 0 ? 'destructive' : 'default',
          onPress: () => void leave(),
        },
      ],
    )
  return (
    <Screen bar={<TopBar title={t('settings.account')} />} className="gap-4">
      <ReadField
        label={t('signIn.emailLabel')}
        value={email}
        end={
          <RoundButton
            look="quiet"
            icon="copy-fill"
            label={t('copy')}
            onPress={() => void copy()}
          />
        }
      />
      <Card className="py-1.5">
        <Rows>
          <Row
            start={<Tile icon="sign-out-fill" />}
            title={t('settings.signOut')}
            onPress={busy ? undefined : askOut}
            end={busy ? <Icon name="clock-fill" size={18} tone="ink3" /> : null}
          />
          <Row
            start={<Tile icon="trash-fill" />}
            title={t('settings.delete')}
            chevron
            onPress={() => router.push('/settings/delete')}
          />
        </Rows>
      </Card>
    </Screen>
  )
}
