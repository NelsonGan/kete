import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { ApiError, useGarages, useSync } from '@/data'
import { api } from '@/data/api'
import { reportError } from '@/lib/errors'
import { Button, Empty, Loader, Screen, TopBar, useToast } from '@/ui'

export default function Join() {
  const { t } = useTranslation()
  const router = useRouter()
  const toast = useToast()
  const sync = useSync()
  const garages = useGarages()
  const { code } = useLocalSearchParams<{ code: string }>()
  const [busy, setBusy] = useState(false)
  const invite = useQuery({
    queryKey: ['invite', code],
    queryFn: () =>
      api<{ garage_id?: string; owner_name: string; vehicles: number; full: boolean }>(
        `/v1/invites/${code}`,
      ),
    gcTime: 0,
    meta: { persist: false },
  })
  const accept = async () => {
    setBusy(true)
    try {
      await api(`/v1/invites/${code}/accept`, { method: 'POST', json: {} })
      await sync()
      toast({ title: t('join.joined') })
      router.dismissTo('/garage')
    } catch (error) {
      const api = error instanceof ApiError ? error : null
      if (!api?.offline && api?.code !== 'garage_full') reportError(error, { where: 'join' })
      toast({
        title: t(
          api?.offline ? 'offline' : api?.code === 'garage_full' ? 'join.full' : 'join.gone',
        ),
        icon: 'warning-circle-fill',
      })
      setBusy(false)
    }
  }
  const { data, isLoading, error } = invite
  // Not while joining: it is theirs a moment before this screen closes.
  const mine = !busy && garages.some((g) => g.id === data?.garage_id)
  const gone = error instanceof ApiError && error.status === 404
  return (
    <Screen
      bar={<TopBar close />}
      footer={
        mine ? (
          <Button title={t('join.open')} onPress={() => router.dismissTo('/garage')} />
        ) : data && !data.full ? (
          <Button title={t('join.accept')} busy={busy} onPress={() => void accept()} />
        ) : error && !gone ? (
          <Button title={t('retry')} onPress={() => void invite.refetch()} />
        ) : undefined
      }
    >
      <View className="pt-16">
        {isLoading ? (
          <Loader label={t('loading')} />
        ) : mine ? (
          <Empty icon="garage-fill" title={t('join.already')} />
        ) : data ? (
          <Empty
            icon={data.full ? 'warning-fill' : 'garage-fill'}
            title={data.full ? t('join.full') : t('join.title', { name: data.owner_name })}
            detail={data.full ? undefined : t('join.detail', { count: data.vehicles })}
          />
        ) : (
          <Empty
            icon={gone ? 'link-bold' : 'cloud-slash-fill'}
            title={t(gone ? 'join.gone' : 'offline')}
            detail={gone ? t('join.goneDetail') : undefined}
          />
        )}
      </View>
    </Screen>
  )
}
