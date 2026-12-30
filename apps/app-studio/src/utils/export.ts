import { toPng, toJpeg } from 'html-to-image';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { APP_STORE_ASSETS, type AppStorePlacement } from '../data/appStoreAssets';

/**
 * 6.9" iPhone — the size App Store Connect now asks for, and the one the
 * source screenshots were taken at (1320 × 2868, same aspect). Apple files
 * both 6.7" and 6.9" under the APP_IPHONE_67 display type.
 */
const EXPORT_WIDTH = 1290;
const EXPORT_HEIGHT = 2796;
/**
 * iPhone Duo open on its side, the size its inner display captures at turned
 * upright. App Store Connect files it as APP_IPHONE_DUO.
 */
const DUO_EXPORT_WIDTH = 2853;
const DUO_EXPORT_HEIGHT = 2007;
/** 13" iPad Pro, upright. */
const IPAD_EXPORT_WIDTH = 2064;
const IPAD_EXPORT_HEIGHT = 2752;
/** Google Play phone, 9:16, the tallest it takes for featuring. */
const ANDROID_EXPORT_WIDTH = 1080;
const ANDROID_EXPORT_HEIGHT = 1920;
/** Google Play feature graphic. */
const FEATURE_EXPORT_WIDTH = 1024;
const FEATURE_EXPORT_HEIGHT = 500;
/** Square card for the website and social. */
const LANDING_EXPORT_WIDTH = 1200;
const LANDING_EXPORT_HEIGHT = 1200;

export type DeviceType = 'phone' | 'duo' | 'ipad' | 'android' | 'feature' | 'landing';
/** Creative assets export separately and never enter the screenshot uploader. */
export type ExportDevice = DeviceType | AppStorePlacement;
export const isAppStoreCreative = (device: string): device is AppStorePlacement =>
  device === 'header';
export const extensionFor = (device: ExportDevice) => device === 'header' ? 'jpg' : 'png';

export function dimsFor(device: ExportDevice) {
  if (isAppStoreCreative(device)) {
    const { width, height } = APP_STORE_ASSETS[device];
    return { width, height };
  }
  if (device === 'duo') return { width: DUO_EXPORT_WIDTH, height: DUO_EXPORT_HEIGHT };
  if (device === 'ipad') return { width: IPAD_EXPORT_WIDTH, height: IPAD_EXPORT_HEIGHT };
  if (device === 'android') return { width: ANDROID_EXPORT_WIDTH, height: ANDROID_EXPORT_HEIGHT };
  if (device === 'feature') return { width: FEATURE_EXPORT_WIDTH, height: FEATURE_EXPORT_HEIGHT };
  if (device === 'landing') return { width: LANDING_EXPORT_WIDTH, height: LANDING_EXPORT_HEIGHT };
  return { width: EXPORT_WIDTH, height: EXPORT_HEIGHT };
}

/** Refuse incomplete assets instead of exporting an empty frame. */
export async function captureScene(element: HTMLElement, device: ExportDevice): Promise<string> {
  if (!element.isConnected) throw new Error('The screenshot view changed during export.');
  await document.fonts.ready;
  await Promise.all(Array.from(element.querySelectorAll('img'), async (image) => {
    try {
      await image.decode();
    } catch {
      throw new Error(`Could not load a screenshot image: ${image.getAttribute('src')}`);
    }
  }));
  if (!element.isConnected) throw new Error('The screenshot view changed during export.');
  const options = {
    ...dimsFor(device),
    pixelRatio: 1,
    cacheBust: true,
    style: { transform: 'none' },
  };
  // JPEG has no alpha channel; Apple disallows alpha even in an opaque PNG.
  return isAppStoreCreative(device)
    ? toJpeg(element, { ...options, quality: 0.96, backgroundColor: element.style.backgroundColor || '#FFCB05' })
    : toPng(element, options);
}

export async function exportSingleScreenshot(
  element: HTMLElement,
  filename: string,
  device: ExportDevice = 'phone',
): Promise<void> {
  const dataUrl = await captureScene(element, device);
  const link = document.createElement('a');
  link.download = `${filename}.${extensionFor(device)}`;
  link.href = dataUrl;
  link.click();
}

export async function exportAllScreenshots(
  elements: Map<string, HTMLElement>,
  locale: string,
  device: ExportDevice = 'phone',
): Promise<void> {
  if (!elements.size) throw new Error('There are no screenshots to export.');
  const zip = new JSZip();
  const folderName = isAppStoreCreative(device)
    ? `kete-app-store-${device}-${locale}`
    : device === 'ipad' || device === 'duo' || device === 'android'
    ? `kete-screenshots-${device}-${locale}`
    : `kete-screenshots-${locale}`;
  const folder = zip.folder(folderName)!;

  for (const [name, element] of elements) {
    const dataUrl = await captureScene(element, device);
    folder.file(`${name}.${extensionFor(device)}`, dataUrl.split(',')[1], { base64: true });
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  saveAs(blob, `${folderName}.zip`);
}

/**
 * Export every locale into one zip, a folder per locale.
 * `prepareLocale` must switch the app to the locale, wait for the scenes to
 * render, and return the elements to capture keyed by file name (no extension).
 */
export async function exportAllLocalesScreenshots(
  locales: string[],
  device: ExportDevice,
  prepareLocale: (locale: string) => Promise<Map<string, HTMLElement>>,
): Promise<void> {
  if (!locales.length) throw new Error('There are no languages to export.');
  const zip = new JSZip();
  const root = device === 'phone'
    ? 'kete-screenshots-all'
    : `kete-${device}-all`;

  for (const locale of locales) {
    const elements = await prepareLocale(locale);
    if (!elements.size) throw new Error(`There are no screenshots for ${locale}.`);
    const folder = zip.folder(`${root}/${locale}`)!;
    for (const [name, element] of elements) {
      const dataUrl = await captureScene(element, device);
      folder.file(`${name}.${extensionFor(device)}`, dataUrl.split(',')[1], { base64: true });
    }
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  saveAs(blob, `${root}.zip`);
}

export {
  EXPORT_WIDTH, EXPORT_HEIGHT,
  DUO_EXPORT_WIDTH, DUO_EXPORT_HEIGHT,
  IPAD_EXPORT_WIDTH, IPAD_EXPORT_HEIGHT,
  ANDROID_EXPORT_WIDTH, ANDROID_EXPORT_HEIGHT,
  FEATURE_EXPORT_WIDTH, FEATURE_EXPORT_HEIGHT,
  LANDING_EXPORT_WIDTH, LANDING_EXPORT_HEIGHT,
};
