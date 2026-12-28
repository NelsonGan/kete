import { useLocalSearchParams } from 'expo-router'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { ApiError, useSession } from '@/data'
import { sendCode, signInWithCode } from '@/data/auth'
import { track } from '@/lib/analytics'
import { reportError } from '@/lib/errors'
import { haptic } from '@/lib/haptics'
import { Button, Field, Screen, Text, TopBar, useToast } from '@/ui'

export default function Code() {
  const { t } = useTranslation()
  const toast = useToast()
  const { signIn } = useSession()
  const { email = '' } = useLocalSearchParams<{ email: string }>()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const tried = useRef('')

  const say = (e: unknown) => {
    if (e instanceof ApiError) {
      if (e.offline) return t('signIn.offline')
      if (e.status === 429) return t('signIn.slowDown')
      if (/EXPIRED|TOO_MANY/i.test(e.code)) return t('signIn.codeExpired')
      if (e.status < 500) return t('signIn.codeWrong')
    }
    reportError(e, { where: 'sign-in code' })
    return t('signIn.failed')
  }
  const submit = async (value: string) => {
    if (busy || value.length !== 6 || tried.current === value) return
    tried.current = value
    setBusy(true)
    setError(null)
    try {
      signIn(await signInWithCode(email, value))
      track('Signed In', { method: 'email' })
    } catch (e) {
      haptic.warn()
      setError(say(e))
      setBusy(false)
      // Trying the same digits again is fine once the signal is back.
      if (e instanceof ApiError && e.offline) tried.current = ''
    }
  }
  const again = async () => {
    try {
      await sendCode(email)
      setCode('')
      setError(null)
      tried.current = ''
      toast({ title: t('signIn.sentAgain') })
    } catch (e) {
      setError(say(e))
    }
  }
  return (
    <Screen
      bar={<TopBar />}
      keyboard
      className="gap-4 pt-6"
      footer={
        <Button
          title={t('next')}
          busy={busy}
          disabled={code.length !== 6}
          onPress={() => {
            tried.current = ''
            void submit(code)
          }}
        />
      }
    >
      <View className="gap-2 pb-2">
        <Text variant="title" accessibilityRole="header">
          {t('signIn.codeTitle')}
        </Text>
        <Text tone="ink2">{t('signIn.codeDetail', { email })}</Text>
      </View>
      <Field
        autoFocus
        label={t('signIn.codeLabel')}
        error={error}
        value={code}
        onChangeText={(text) => {
          const digits = text.replace(/\D/g, '').slice(0, 6)
          setCode(digits)
          if (error) setError(null)
          void submit(digits)
        }}
        keyboardType="number-pad"
        inputMode="numeric"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={8}
      />
      <Button look="quiet" size="md" title={t('signIn.again')} onPress={() => void again()} />
    </Screen>
  )
}
