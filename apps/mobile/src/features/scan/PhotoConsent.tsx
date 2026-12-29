import * as Linking from 'expo-linking'
import { useTranslation } from 'react-i18next'
import { useSession } from '@/data'
import { env } from '@/lib/env'
import { createJsonStore } from '@/lib/store'
import { Button, Press, Sheet, Text } from '@/ui'

/**
 * Whether a driver has agreed to photos being read by somebody else's AI. Kept by
 * account, because two people can share a phone. Both stores want a yes before the
 * first photo is sent, and a way to take it back: Settings has that.
 */
const store = createJsonStore<boolean>('kete-photo-consent', (v) => v === true)

export function usePhotoConsent(): [allowed: boolean, allow: (yes: boolean) => void] {
  const id = useSession().user?.id ?? ''
  const allowed = store.useValue(id)
  return [allowed, (yes) => store.set(id, yes)]
}

/** The answer as it is now, for just before a photo leaves the phone. */
export const photoAllowed = (userId: string): boolean => userId !== '' && store.get(userId)

/** What is sent, who reads it, and what is kept. */
export function PhotoConsentWords() {
  const { t } = useTranslation()
  return (
    <>
      <Text variant="fact" accessibilityRole="header">
        {t('scan.consentTitle')}
      </Text>
      <Text variant="support" tone="ink2">
        {t('scan.consentDetail')}
      </Text>
      <Text variant="support" tone="ink2">
        {t('scan.consentKept')}
      </Text>
      <Press
        accessibilityRole="link"
        hitSlop={10}
        onPress={() => void Linking.openURL(`${env.apiUrl}/privacy`)}
      >
        <Text variant="small" style={{ textDecorationLine: 'underline' }}>
          {t('settings.privacy')}
        </Text>
      </Press>
    </>
  )
}

/** The same words from Settings, to change the answer. */
export function PhotoConsentSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const [allowed, allow] = usePhotoConsent()
  const answer = () => {
    allow(!allowed)
    onClose()
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      footer={
        <>
          <Button title={t(allowed ? 'scan.consentStop' : 'scan.consentAllow')} onPress={answer} />
          <Button look="quiet" title={t('close')} onPress={onClose} />
        </>
      }
    >
      <PhotoConsentWords />
    </Sheet>
  )
}
