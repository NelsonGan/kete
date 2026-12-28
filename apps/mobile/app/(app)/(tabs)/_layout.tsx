import { Tabs, useRouter } from 'expo-router'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useVehicles } from '@/data'
import { useTheme } from '@/theme'
import { type Tab, TabBar } from '@/ui'

export default function TabsLayout() {
  const { t } = useTranslation()
  const { color } = useTheme()
  const router = useRouter()
  const any = useVehicles().length > 0
  const tabs = useMemo<Tab[]>(
    () => [
      { key: 'index', title: t('tabs.dash'), icon: 'gauge-bold', iconOn: 'gauge-fill' },
      { key: 'logbook', title: t('tabs.logbook'), icon: 'receipt-bold', iconOn: 'receipt-fill' },
      { key: 'nearby', title: t('tabs.nearby'), icon: 'map-pin-bold', iconOn: 'map-pin-fill' },
      { key: 'garage', title: t('tabs.garage'), icon: 'garage-bold', iconOn: 'garage-fill' },
    ],
    [t],
  )
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.canvas } }}
      tabBar={({ state, navigateToTab }) => (
        <TabBar
          tabs={tabs}
          current={state.routes[state.index]?.name ?? 'index'}
          onTab={(key) => {
            const route = state.routes.find((r) => r.name === key)
            if (route) navigateToTab(route.key)
          }}
          onAdd={() => router.push(any ? '/add' : '/vehicle/add')}
          addLabel={t('tabs.add')}
        />
      )}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="logbook" />
      <Tabs.Screen name="nearby" />
      <Tabs.Screen name="garage" />
    </Tabs>
  )
}
