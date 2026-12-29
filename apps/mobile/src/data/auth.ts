import { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync, randomUUID } from 'expo-crypto'
import { Platform } from 'react-native'
import { currentLanguage } from '@/i18n'
import { env } from '@/lib/env'
import { ApiError, api } from './api'
import type { SignedIn } from './session'

interface Answer {
  token: string
  user: SignedIn
}

/** Asks for a six-digit code. Answers the same whether or not the address is known. */
export const sendCode = (email: string) =>
  api('/api/auth/email-otp/send-verification-otp', {
    method: 'POST',
    json: { email, type: 'sign-in' },
    // For the email, when the account has no language of its own yet.
    headers: { 'x-kete-language': currentLanguage() },
  })

export const signInWithCode = (email: string, otp: string) =>
  api<Answer>('/api/auth/sign-in/email-otp', { method: 'POST', json: { email, otp } })

const social = (provider: 'apple' | 'google', idToken: { token: string; nonce?: string }) =>
  api<Answer>('/api/auth/sign-in/social', { method: 'POST', json: { provider, idToken } })

/** Null when the driver closed Apple's sheet, which is not a failure. */
export async function signInWithApple(): Promise<Answer | null> {
  const Apple = await import('expo-apple-authentication')
  // Apple puts the hash in its token and the server gets the original, so a
  // stolen token cannot be used by anybody who does not have both.
  const nonce = randomUUID()
  const hashed = await digestStringAsync(CryptoDigestAlgorithm.SHA256, nonce, {
    encoding: CryptoEncoding.HEX,
  })
  let credential: Awaited<ReturnType<typeof Apple.signInAsync>>
  try {
    credential = await Apple.signInAsync({
      requestedScopes: [
        Apple.AppleAuthenticationScope.FULL_NAME,
        Apple.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashed,
    })
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return null
    throw error
  }
  if (!credential.identityToken) throw new ApiError(400, 'no_token')
  const answer = await social('apple', { token: credential.identityToken, nonce })
  return {
    ...answer,
    // Apple says the name once, on the very first sign-in, and only to the app.
    user: { ...answer.user, name: answer.user.name || credential.fullName?.givenName || '' },
    appleCode: credential.authorizationCode,
  } as Answer & { appleCode: string | null }
}

export const googleConfigured = Boolean(
  env.googleWebClientId && (Platform.OS === 'android' || env.googleIosClientId),
)

export async function signInWithGoogle(): Promise<Answer | null> {
  const { GoogleSignin } = await import('@react-native-google-signin/google-signin')
  GoogleSignin.configure({
    webClientId: env.googleWebClientId ?? undefined,
    iosClientId: env.googleIosClientId ?? undefined,
  })
  await GoogleSignin.hasPlayServices()
  const result = await GoogleSignin.signIn()
  if (result.type !== 'success' || !result.data.idToken) return null
  return social('google', { token: result.data.idToken })
}
