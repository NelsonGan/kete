// PostHog wraps Expo's config to add the debug ids that match a crash to its
// source map. NativeWind goes last, so its CSS transformer is outermost.
//
// No watchFolders or nodeModulesPaths: expo/metro-config resolves the workspace
// by itself since SDK 52, and setting them by hand breaks pnpm's isolated store.
const { withNativeWind } = require('nativewind/metro')
const { getPostHogExpoConfig } = require('posthog-react-native/metro')

const config = getPostHogExpoConfig(__dirname)

module.exports = withNativeWind(config, { input: './global.css' })
