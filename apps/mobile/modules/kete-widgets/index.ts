import { requireOptionalNativeModule } from 'expo'

/** A widget drawn as a picture, `width` by `height` in points. */
export interface WidgetPreviewOptions {
  kind: string
  size: 'small' | 'medium' | 'large'
  width: number
  height: number
  dark: boolean
}

/**
 * Where the app leaves what the widgets draw. Absent in tests, and in a build made
 * before the module existed, which an update can put this JavaScript onto.
 */
interface KeteWidgetsNativeModule {
  /** `files` are the pictures the document names, by their names, and where they are now. */
  setSnapshot(json: string, files: Record<string, string>): Promise<void>
  clearSnapshot(): Promise<void>
  /** The widget's own code, drawn to a file. */
  preview(
    json: string,
    files: Record<string, string>,
    options: WidgetPreviewOptions,
  ): Promise<string | null>
  /** Whether the launcher lets an app offer a widget. Never on iOS. */
  canPin(): boolean
  pin(kind: string): Promise<boolean>
}

export const getWidgetsModule = (): KeteWidgetsNativeModule | null =>
  requireOptionalNativeModule<KeteWidgetsNativeModule>('KeteWidgets')
