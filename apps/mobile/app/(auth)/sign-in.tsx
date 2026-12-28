import * as Linking from 'expo-linking'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Text as NativeText, Platform, View } from 'react-native'
import { ApiError, useSession, useSignInMethods } from '@/data'
import { api, setToken } from '@/data/api'
import { googleConfigured, sendCode, signInWithApple, signInWithGoogle } from '@/data/auth'
import { track } from '@/lib/analytics'
import { appVariant } from '@/lib/app'
import { env } from '@/lib/env'
import { reportError } from '@/lib/errors'
import { useOnline } from '@/lib/online'
import { Button, Field, Notice, Screen, Text, TopBar } from '@/ui'

type Busy = 'apple' | 'google' | 'email' | null

export default function SignIn() {
  const { t } = useTranslation()
  const router = useRouter()
  const online = useOnline()
  const { signIn } = useSession()
  const { data: methods } = useSignInMethods()
  const [busy, setBusy] = useState<Busy>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [byMail, setByMail] = useState(false)

  const attempt = async (kind: Exclude<Busy, null>, work: () => Promise<void>) => {
    if (busy) return
    setProblem(null)
    setBusy(kind)
    try {
      await work()
    } catch (error) {
      if (error instanceof ApiError && error.offline) setProblem(t('signIn.offline'))
      else if (error instanceof ApiError && error.status === 429) setProblem(t('signIn.slowDown'))
      else {
        reportError(error, { where: 'sign in', kind })
        setProblem(t('signIn.failed'))
      }
    } finally {
      setBusy(null)
    }
  }
  const provider = (kind: 'apple' | 'google') =>
    attempt(kind, async () => {
      const answer = await (kind === 'apple' ? signInWithApple() : signInWithGoogle())
      if (!answer) return
      const { appleCode } = answer as { appleCode?: string | null }
      if (kind === 'apple') {
        setToken(answer.token)
        // The name first: the garage is made with it on the first sync. The code
        // lets the server tell Apple to forget us when the account is deleted.
        if (answer.user.name) {
          await api('/v1/account', { method: 'PATCH', json: { name: answer.user.name } }).catch(
            () => undefined,
          )
        }
        if (appleCode) {
          await api('/v1/account/apple', { method: 'POST', json: { code: appleCode } }).catch(
            () => undefined,
          )
        }
      }
      signIn(answer)
      track('Signed In', { method: kind })
    })

  const address = email.trim().toLowerCase()
  const looksRight = /^\S+@\S+\.\S{2,}$/.test(address)
  const byEmail = () =>
    attempt('email', async () => {
      await sendCode(address)
      router.push({ pathname: '/code', params: { email: address } })
    })

  const showApple = Platform.OS === 'ios' && appVariant !== 'simulator' && methods?.apple !== false
  const showGoogle = googleConfigured && methods?.google === true
  const link = (path: string, words: string) => (
    <NativeText
      key={path}
      accessibilityRole="link"
      onPress={() => void Linking.openURL(`${env.apiUrl}${path}`)}
      style={{ textDecorationLine: 'underline' }}
    >
      {words}
    </NativeText>
  )
  // The sentence is one string for the translator, with the links dropped into it.
  const terms = t('signIn.terms', { terms: '[[terms]]', privacy: '[[privacy]]' }).split(
    /(\[\[\w+\]\])/,
  )

  return (
    <Screen bar={<TopBar />} keyboard className="gap-4 pt-6">
      <Text variant="title" accessibilityRole="header" style={{ paddingBottom: 8 }}>
        {t('signIn.title')}
      </Text>
      {!online ? (
        <Notice icon="cloud-slash-fill" title={t('offline')} detail={t('signIn.offline')} />
      ) : null}
      {problem ? <Notice look="bad" icon="warning-circle-fill" title={problem} /> : null}
      {showApple ? (
        <Button
          title={t('signIn.apple')}
          icon="apple-logo-fill"
          busy={busy === 'apple'}
          onPress={() => void provider('apple')}
        />
      ) : null}
      {showGoogle ? (
        <Button
          look="card"
          title={t('signIn.google')}
          icon="google-logo-bold"
          busy={busy === 'google'}
          onPress={() => void provider('google')}
        />
      ) : null}
      {methods?.email !== false ? (
        // Three equal choices. The third opens where it is, instead of another screen.
        byMail || !(showApple || showGoogle) ? (
          <View className="gap-3">
            <Field
              autoFocus={byMail}
              label={t('signIn.emailLabel')}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              inputMode="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="send"
              onSubmitEditing={() => looksRight && void byEmail()}
            />
            <Button
              title={t('signIn.sendCode')}
              icon="envelope-simple-fill"
              busy={busy === 'email'}
              disabled={!looksRight}
              onPress={() => void byEmail()}
            />
          </View>
        ) : (
          <Button
            look="card"
            title={t('signIn.email')}
            icon="envelope-simple-fill"
            onPress={() => setByMail(true)}
          />
        )
      ) : null}
      <Text variant="caption" tone="ink3" center>
        {terms.map((part) =>
          part === '[[terms]]'
            ? link('/terms', t('signIn.termsLink'))
            : part === '[[privacy]]'
              ? link('/privacy', t('signIn.privacyLink'))
              : part,
        )}
      </Text>
    </Screen>
  )
}
