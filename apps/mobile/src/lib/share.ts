import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import type { ComponentRef, RefObject } from 'react'
import type { View } from 'react-native'
import { track } from './analytics'
import { reportError } from './errors'

export type ViewRef = ComponentRef<typeof View>

// The package ships its source as its types, and that source does not compile
// against this version of React Native. The one function used is written out.
const { captureRef } = require('react-native-view-shot') as {
  captureRef: (
    ref: RefObject<ViewRef | null>,
    options: { format: 'png'; quality: number; result: 'tmpfile' },
  ) => Promise<string>
}

/** Shares what is on screen inside a view, as a picture. */
export async function shareView(ref: RefObject<ViewRef | null>, title: string): Promise<void> {
  track('Shared', { what: 'picture' })
  try {
    const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' })
    await Sharing.shareAsync(uri.startsWith('file:') ? uri : `file://${uri}`, {
      mimeType: 'image/png',
      dialogTitle: title,
      UTI: 'public.png',
    })
  } catch (error) {
    reportError(error, { where: 'share picture' })
  }
}

/** A page of HTML as a PDF, made on the phone. */
export async function sharePdf(name: string, html: string): Promise<void> {
  track('Shared', { what: 'pdf' })
  try {
    const { printToFileAsync } = await import('expo-print')
    const { uri } = await printToFileAsync({
      html,
      // A4. iOS takes its margins from here and Android from the page's own CSS.
      width: 595,
      height: 842,
      margins: { top: 48, bottom: 48, left: 45, right: 45 },
    })
    const file = new File(Paths.cache, name)
    if (file.exists) file.delete()
    new File(uri).move(file)
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/pdf',
      dialogTitle: name,
      UTI: 'com.adobe.pdf',
    })
  } catch (error) {
    reportError(error, { where: 'share pdf' })
  }
}

export async function shareText(name: string, text: string, mimeType: string): Promise<void> {
  track('Shared', { what: 'spreadsheet' })
  try {
    const file = new File(Paths.cache, name)
    if (file.exists) file.delete()
    file.create()
    file.write(text)
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name })
  } catch (error) {
    reportError(error, { where: 'share file' })
  }
}
