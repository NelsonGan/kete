import { Stack } from 'expo-router'
import { useTheme } from '@/theme'

export const unstable_settings = { anchor: 'welcome' }

export default function AuthLayout() {
  const { color } = useTheme()
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.canvas } }}
    />
  )
}
