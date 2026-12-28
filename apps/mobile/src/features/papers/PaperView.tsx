import { File } from 'expo-file-system'
import { Image } from 'expo-image'
import * as Sharing from 'expo-sharing'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useMediaUri } from '@/data'
import { Button, Icon, Loader, Text } from '@/ui'

/** One page of a paper: a photo as it is, and a PDF as something to open. */
export function PaperPage({ garage, id, height }: { garage: string; id: string; height: number }) {
  const { t } = useTranslation()
  const uri = useMediaUri(garage, id)
  const [pdf, setPdf] = useState<boolean | null>(null)
  useEffect(() => {
    if (!uri) return
    let live = true
    void isPdf(uri).then((yes) => live && setPdf(yes))
    return () => {
      live = false
    }
  }, [uri])
  if (!uri || pdf === null) {
    return (
      <View className="items-center justify-center rounded-card bg-card" style={{ height }}>
        <Loader label={t('loading')} />
      </View>
    )
  }
  if (pdf) {
    return (
      <View
        className="items-center justify-center gap-3 rounded-card bg-card p-6"
        style={{ height: Math.min(height, 220) }}
      >
        <Icon name="file-text-fill" size={44} />
        <Text variant="label">PDF</Text>
        <Button
          size="sm"
          look="quiet"
          title={t('glovebox.show')}
          onPress={() =>
            void Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' })
          }
        />
      </View>
    )
  }
  return (
    <Image
      source={{ uri }}
      style={{ height, width: '100%', borderRadius: 22 }}
      contentFit="contain"
      accessibilityLabel={t('log.photo')}
    />
  )
}

/** Files are kept without an extension, so the first bytes say what they are. */
async function isPdf(uri: string): Promise<boolean> {
  try {
    const handle = new File(uri).open()
    const head = await handle.readBytes(4)
    handle.close()
    return String.fromCharCode(...head) === '%PDF'
  } catch {
    return false
  }
}
