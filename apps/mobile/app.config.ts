import type { ConfigContext, ExpoConfig } from 'expo/config'

/**
 * What app.json cannot say: anything that depends on where the app is built.
 *
 * `APP_VARIANT=simulator` is a local, unsigned build. Expo refuses to build one
 * that carries the Sign in with Apple entitlement without a signing identity, so
 * it drops that entitlement, and the button with it.
 */
const variant = process.env.APP_VARIANT || 'production'
const isStoreBuild = process.env.EAS_BUILD_PROFILE === 'production'

type Plugin = NonNullable<ExpoConfig['plugins']>[number]
const nameOf = (plugin: Plugin) => (Array.isArray(plugin) ? plugin[0] : plugin)

/**
 * The store version. Not in app.json, which is part of the native fingerprint:
 * raising it there would cut every older version off from over-the-air updates
 * though nothing JavaScript can call has changed (README: Over-the-air updates).
 */
function appVersion(): string {
  const version =
    process.env.APP_VERSION?.trim() || (require('./version.json') as { version: string }).version
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`The app version must be MAJOR.MINOR.PATCH (got "${version}").`)
  }
  return version
}

/** Google Sign-In needs its URL scheme compiled in. Without one the app hides the button. */
function googlePlugin(): Plugin[] {
  const iosUrlScheme = process.env.GOOGLE_IOS_URL_SCHEME?.trim()
  return iosUrlScheme ? [['@react-native-google-signin/google-signin', { iosUrlScheme }]] : []
}

/** Uploads source maps and native symbols, where PostHog's key is. */
function postHogPlugin(): Plugin[] {
  return process.env.POSTHOG_CLI_API_KEY?.trim()
    ? [['posthog-react-native/expo', { uploadNativeSymbols: true, skipOnConflict: true }]]
    : []
}

/**
 * Every build takes updates from one channel, `production` as app.json says. A
 * local release build made to try an update names a channel no store build uses.
 * A store build that could not ask our server for updates could only ever be
 * fixed by another store release, so it refuses to be built that way.
 */
function withUpdateChannel(plugins: Plugin[]): Plugin[] {
  const channel = process.env.HOT_UPDATER_CHANNEL?.trim()
  if (isStoreBuild) {
    if (channel && channel !== 'production') {
      throw new Error(`HOT_UPDATER_CHANNEL=${channel} is set for a store build.`)
    }
    if (!/^[A-Za-z0-9_-]{16,}$/.test(process.env.EXPO_PUBLIC_HOT_UPDATER_API_KEY ?? '')) {
      throw new Error('EXPO_PUBLIC_HOT_UPDATER_API_KEY is not set for this store build.')
    }
    if (!/^https:\/\/\S+$/.test(process.env.EXPO_PUBLIC_API_URL ?? '')) {
      throw new Error('EXPO_PUBLIC_API_URL is not set for this store build.')
    }
    const { otaOrigin } = require('./version.json') as { otaOrigin: string }
    if (process.env.EXPO_PUBLIC_HOT_UPDATER_URL?.trim() || otaOrigin.includes('REPLACE_WITH')) {
      throw new Error(
        'A store build takes updates from the address in version.json, once it is set.',
      )
    }
  }
  if (!channel) return plugins
  return plugins.map((plugin) =>
    Array.isArray(plugin) && plugin[0] === '@hot-updater/expo'
      ? ['@hot-updater/expo', { ...(plugin[1] as object), channel }]
      : plugin,
  )
}

/** Tells EAS about the widget extension, which needs a profile of its own. */
function easExtra(config: Partial<ExpoConfig>) {
  const { easExtension } = require('./plugins/withWidgets') as {
    easExtension: (bundleId: string) => object
  }
  const bundleId = config.ios?.bundleIdentifier
  if (!bundleId) return config.extra?.eas
  const appExtensions = [easExtension(bundleId)]
  return { ...config.extra?.eas, build: { experimental: { ios: { appExtensions } } } }
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const simulator = variant === 'simulator'
  const base = (config.plugins ?? []) as Plugin[]
  const plugins = [
    ...withUpdateChannel(
      simulator ? base.filter((p) => nameOf(p) !== 'expo-apple-authentication') : base,
    ),
    ...googlePlugin(),
    ...postHogPlugin(),
    // Autolinking puts the entitlement back, so it is taken out last.
    ...(simulator ? (['./plugins/withoutAppleSignIn'] as Plugin[]) : []),
  ]
  return {
    ...config,
    name: config.name ?? 'Kete',
    slug: config.slug ?? 'kete',
    version: appVersion(),
    ios: { ...config.ios, usesAppleSignIn: !simulator },
    plugins,
    extra: { ...config.extra, eas: easExtra(config), appVariant: variant },
  }
}
