import { Stack } from 'expo-router'
import { SetupProvider } from '@/data/garage'
import { useTheme } from '@/theme'

export const unstable_settings = { anchor: 'welcome' }

export default function AuthLayout() {
  const { color } = useTheme()
  return (
    <SetupProvider>
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.canvas } }}
      />
    </SetupProvider>
  )
}
