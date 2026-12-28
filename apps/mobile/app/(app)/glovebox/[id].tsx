import { useLocalSearchParams, useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useWindowDimensions } from 'react-native'
import { useActions, useTable } from '@/data'
import { PaperPage } from '@/features/papers/PaperView'
import { useSettleExpiry } from '@/features/papers/useSettleExpiry'
import { longDate, today } from '@/lib/dates'
import { Button, Empty, Screen, Tag, TopBar, useLeave } from '@/ui'

export default function PaperRoute() {
  const { t } = useTranslation()
  const router = useRouter()
  const leave = useLeave()
  const window = useWindowDimensions()
  const { id } = useLocalSearchParams<{ id: string }>()
  const paper = useTable('document')[id]
  const { write } = useActions()
  const settle = useSettleExpiry()
  if (!paper) {
    return (
      <Screen bar={<TopBar />}>
        <Empty icon="file-text-fill" title={t('deleted')} />
      </Screen>
    )
  }
  const gone = paper.until !== null && paper.until < today()
  return (
    <Screen
      bar={
        <TopBar
          title={paper.title ?? t(`glovebox.types.${paper.type}`)}
          action={{
            icon: 'pencil-simple-fill',
            label: t('edit'),
            onPress: () => router.push({ pathname: '/glovebox/new', params: { id: paper.id } }),
          }}
        />
      }
    >
      {paper.until ? (
        <Tag
          light={gone ? 'red' : 'green'}
          title={t(gone ? 'glovebox.expired' : 'glovebox.until', { date: longDate(paper.until) })}
        />
      ) : null}
      {paper.media.map((media) => (
        <PaperPage key={media} garage={paper.garage_id} id={media} height={window.height * 0.62} />
      ))}
      {paper.media.length === 0 ? <Empty icon="image-fill" title={t('glovebox.noPhoto')} /> : null}
      <Button
        look="quiet"
        size="md"
        title={t('glovebox.remove')}
        onPress={() => {
          write(
            { table: 'document', del: { id: paper.id, garage_id: paper.garage_id } },
            ...settle(paper, null),
          )
          leave()
        }}
      />
    </Screen>
  )
}
