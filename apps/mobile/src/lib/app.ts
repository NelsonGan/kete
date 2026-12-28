import Constants from 'expo-constants'

/** `simulator` for a local, unsigned build, which cannot use Sign in with Apple. */
export const appVariant = String(Constants.expoConfig?.extra?.appVariant ?? 'production')
export const appVersion = Constants.expoConfig?.version ?? '1.0.0'
