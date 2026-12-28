import { requireOptionalNativeModule } from 'expo'

/**
 * Where the app leaves what the widgets draw. Absent in tests, and in a build made
 * before the module existed, which an update can put this JavaScript onto.
 */
interface KeteWidgetsNativeModule {
  setSnapshot(json: string): void
  clearSnapshot(): void
}

export const getWidgetsModule = (): KeteWidgetsNativeModule | null =>
  requireOptionalNativeModule<KeteWidgetsNativeModule>('KeteWidgets')
