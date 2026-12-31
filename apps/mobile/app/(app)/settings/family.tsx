import { GARAGE_SEATS, type GarageSummary } from '@kete/shared'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Share, View } from 'react-native'
import { ApiError, useGarages, useSession, useSync } from '@/data'
import { api } from '@/data/api'
import { track } from '@/lib/analytics'
import { reportError } from '@/lib/errors'
import { proScreen } from '@/lib/pro'
import {
  Avatar,
  Button,
  Card,
  Icon,
  Notice,
  Press,
  Row,
  Rows,
  Screen,
  Section,
  Text,
  TopBar,
  useToast,
} from '@/ui'

export default function Family() {
  const { t } = useTranslation()
  const router = useRouter()
  const toast = useToast()
  const sync = useSync()
  const { user } = useSession()
  const garages = useGarages()
  const own = garages.find((g) => g.role === 'owner')
  const joined = garages.filter((g) => g.role === 'member')
  const [busy, setBusy] = useState(false)

  const failed = (error: unknown) => {
    if (!(error instanceof ApiError && error.offline)) reportError(error, { where: 'family' })
    toast({
      title: t(error instanceof ApiError && error.offline ? 'offline' : 'somethingWrong'),
      icon: 'warning-circle-fill',
    })
  }
  const invite = async (fresh: boolean) => {
    if (!own) return
    setBusy(true)
    try {
      const { url } = await api<{ url: string }>(
        `/v1/garages/${own.id}/invite${fresh ? '?new=1' : ''}`,
        {
          method: 'POST',
          json: {},
        },
      )
      track('Shared', { what: 'invite' })
      await Share.share({ message: t('family.inviteText', { url }) })
    } catch (error) {
      if (error instanceof ApiError && error.status === 402) router.push(proScreen('family'))
      else failed(error)
    } finally {
      setBusy(false)
    }
  }
  const remove = async (garage: GarageSummary, userId: string) => {
    try {
      await api(`/v1/garages/${garage.id}/members/${userId}`, { method: 'DELETE', json: {} })
      await sync()
    } catch (error) {
      failed(error)
    }
  }
  const confirm = (title: string, detail: string, action: string, onYes: () => void) =>
    Alert.alert(title, detail, [
      { text: t('cancel'), style: 'cancel' },
      { text: action, style: 'destructive', onPress: onYes },
    ])
  return (
    <Screen
      bar={<TopBar title={t('family.title')} />}
      footer={
        own ? (
          own.pro ? (
            <Button
              title={t('family.invite')}
              icon="share-network-fill"
              busy={busy}
              onPress={() => void invite(false)}
            />
          ) : (
            <Button
              title={t('pro.buy')}
              icon="crown-simple-fill"
              onPress={() => router.push(proScreen('family'))}
            />
          )
        ) : undefined
      }
    >
      <View className="gap-1.5 pt-1 pb-1">
        <Text variant="title" accessibilityRole="header">
          {t('family.heading')}
        </Text>
        <Text tone="ink2">{t('family.detail')}</Text>
      </View>
      {own && !own.pro ? (
        <Notice
          icon="crown-simple-fill"
          title={t('family.needsPro')}
          detail={t('family.needsProDetail')}
        />
      ) : null}
      {own ? (
        <Card className="py-1">
          <Rows>
            {own.members.map((m, i) => (
              <Row
                key={m.user_id}
                start={<Avatar name={m.name} index={i} size={44} />}
                title={m.name}
                detail={t(m.role === 'owner' ? 'family.owner' : 'family.member')}
                end={
                  m.role === 'owner' ? null : (
                    <Press
                      hitSlop={10}
                      accessibilityLabel={`${t('family.remove')}, ${m.name}`}
                      onPress={() =>
                        confirm(
                          t('family.removeTitle', { name: m.name }),
                          t('family.removeDetail'),
                          t('family.remove'),
                          () => void remove(own, m.user_id),
                        )
                      }
                    >
                      <Icon name="x-bold" size={18} tone="ink3" />
                    </Press>
                  )
                }
              />
            ))}
          </Rows>
        </Card>
      ) : null}
      {own?.pro ? (
        <>
          <Text variant="caption" tone="ink3" center>
            {t('family.seats', { count: own.members.length, seats: GARAGE_SEATS })}
          </Text>
          <Button
            look="quiet"
            size="md"
            title={t('family.newLink')}
            onPress={() => void invite(true)}
          />
          <Text variant="caption" tone="ink3" center>
            {t('family.newLinkDetail')}
          </Text>
        </>
      ) : null}
      {joined.map((garage) => (
        <Section key={garage.id} title={garage.name}>
          <Card className="py-1">
            <Rows>
              {garage.members.map((m, i) => (
                <Row
                  key={m.user_id}
                  start={<Avatar name={m.name} index={i} size={44} />}
                  title={m.name}
                  detail={t(m.role === 'owner' ? 'family.owner' : 'family.member')}
                />
              ))}
              <Row
                title={t('family.leave')}
                chevron
                onPress={() =>
                  confirm(
                    t('family.leaveTitle', { name: garage.name }),
                    t('family.leaveDetail'),
                    t('family.leave'),
                    () => void remove(garage, user?.id ?? ''),
                  )
                }
              />
            </Rows>
          </Card>
        </Section>
      ))}
    </Screen>
  )
}
