import { DOCUMENT_TYPES, type Document, type DocumentType, type Vehicle } from '@kete/shared'
import * as DocumentPicker from 'expo-document-picker'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  keepMedia,
  MediaTooLarge,
  useActions,
  useDriver,
  usePeople,
  useTable,
  useVehicle,
} from '@/data'
import { DateRow } from '@/features/log/DateSheet'
import { PersonRow } from '@/features/log/PersonRow'
import { PhotoRow } from '@/features/log/parts'
import { blankDocument } from '@/features/papers/papers'
import { takeShared } from '@/features/share-in/useSharedIn'
import { useThisVehicle } from '@/features/useThisVehicle'
import { reportError } from '@/lib/errors'
import {
  Button,
  Card,
  Chip,
  ChipWrap,
  Empty,
  Field,
  Rows,
  Screen,
  Section,
  Text,
  TopBar,
  useLeave,
  useToast,
} from '@/ui'

export default function NewPaperRoute() {
  const { id, type } = useLocalSearchParams<{ id?: string; type?: DocumentType }>()
  const existing = useTable('document')[id ?? ''] ?? null
  const current = useThisVehicle()
  const vehicle = useVehicle(existing?.vehicle_id) ?? current
  if (!vehicle) return <NoVehicle />
  return <PaperForm vehicle={vehicle} existing={existing} type={type ?? null} />
}

/** A paper belongs to a vehicle. One shared in keeps until there is one. */
function NoVehicle() {
  const { t } = useTranslation()
  const router = useRouter()
  return (
    <Screen bar={<TopBar close />}>
      <Empty icon="garage-fill" title={t('garage.empty')} detail={t('garage.emptyDetail')}>
        <Button title={t('garage.addFirst')} onPress={() => router.replace('/vehicle/add')} />
      </Empty>
    </Screen>
  )
}

function PaperForm({
  vehicle,
  existing,
  type: asked,
}: {
  vehicle: Vehicle
  existing: Document | null
  type: DocumentType | null
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const leave = useLeave()
  const { write } = useActions()
  const people = usePeople(vehicle.garage_id)
  const driver = useDriver(vehicle)
  const [paper, setPaper] = useState<Document>(
    () => existing ?? blankDocument(vehicle, asked ?? 'road_tax', driver?.id ?? null),
  )
  const set = (change: Partial<Document>) => setPaper((p) => ({ ...p, ...change }))
  const person = people.find((p) => p.id === paper.person_id) ?? null

  const failed = useRef((error: unknown) => {
    const large = error instanceof MediaTooLarge
    if (!large) reportError(error, { where: 'keep paper' })
    toast({ title: t(large ? 'glovebox.tooLarge' : 'somethingWrong'), icon: 'warning-circle-fill' })
  })
  const [shared] = useState(() => takeShared('any'))
  useEffect(() => {
    if (!shared) return
    keepMedia(shared.uri, shared.pdf)
      .then((id) => setPaper((p) => ({ ...p, media: [...p.media, id] })))
      .catch((error) => failed.current(error))
  }, [shared])

  const pickPdf = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      })
      const asset = result.canceled ? null : result.assets[0]
      if (!asset) return
      const id = await keepMedia(asset.uri, true)
      set({
        media: [...paper.media, id].slice(0, 12),
        title: paper.title ?? asset.name.replace(/\.pdf$/i, '').slice(0, 80),
      })
    } catch (error) {
      failed.current(error)
    }
  }
  const save = () => {
    const field =
      paper.type === 'insurance'
        ? 'insurance_until'
        : paper.type === 'road_tax'
          ? 'road_tax_until'
          : null
    write(
      { table: 'document', put: { ...paper, title: paper.title?.trim() || null } },
      // The date on the paper is the date the reminders go by.
      ...(field && paper.until && (!vehicle[field] || paper.until > vehicle[field])
        ? [{ table: 'vehicle' as const, put: { ...vehicle, [field]: paper.until } }]
        : []),
    )
    leave()
  }
  const expires = paper.type !== 'grant' && paper.type !== 'receipt'
  return (
    <Screen
      keyboard
      bar={<TopBar title={t(existing ? 'edit' : 'glovebox.add')} close />}
      footer={
        <Button title={t('save')} disabled={!paper.media.length && !paper.until} onPress={save} />
      }
    >
      <Section title={t('glovebox.kind')}>
        <ChipWrap>
          {DOCUMENT_TYPES.map((type) => (
            <Chip
              key={type}
              title={t(`glovebox.types.${type}`)}
              on={paper.type === type}
              onPress={() =>
                set({
                  type,
                  vehicle_id: type === 'licence' ? null : vehicle.id,
                  person_id: type === 'licence' ? (paper.person_id ?? driver?.id ?? null) : null,
                })
              }
            />
          ))}
        </ChipWrap>
      </Section>
      <Card className="py-1">
        <Rows>
          <PhotoRow
            garage={vehicle.garage_id}
            media={paper.media}
            onChange={(media) => set({ media })}
          />
          {expires ? (
            <DateRow
              title={t('glovebox.expires')}
              value={paper.until}
              placeholder={t('cover.noDate')}
              clear={t('glovebox.noExpiry')}
              onChange={(until) => set({ until })}
            />
          ) : null}
          {paper.type === 'licence' && people.length > 1 ? (
            <PersonRow
              people={people}
              value={person}
              title={t('glovebox.whose')}
              onChange={(p) => set({ person_id: p?.id ?? null })}
            />
          ) : null}
        </Rows>
      </Card>
      <Button
        look="quiet"
        size="md"
        icon="file-text-fill"
        title={t('photo.pdf')}
        onPress={() => void pickPdf()}
      />
      <Field
        label={t('glovebox.name')}
        placeholder={t('optional')}
        value={paper.title ?? ''}
        onChangeText={(title) => set({ title })}
        maxLength={80}
      />
      <Text variant="caption" tone="ink3" center>
        {t('glovebox.addDetail')}
      </Text>
    </Screen>
  )
}
