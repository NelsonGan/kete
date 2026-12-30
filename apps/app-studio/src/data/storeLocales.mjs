/**
 * One of our languages to the stores' own locales.
 *
 * Plain ESM, so the Next routes and the command line scripts read the same map: two
 * that disagree are a listing that half updates.
 *
 * The app is sold in Malaysia, Brunei and Singapore. The App Store reads English (UK)
 * and Malay in Malaysia, and English (UK) and Simplified Chinese in Singapore.
 */

/** @type {Record<string, string[]>} */
export const IOS_LOCALE_MAP = { en: ['en-GB'], ms: ['ms'], zh: ['zh-Hans'] };

/** @type {Record<string, string[]>} */
export const ANDROID_LOCALE_MAP = { en: ['en-US'], ms: ['ms'], zh: ['zh-CN'] };

export const IOS_METADATA_LOCALE_MAP = IOS_LOCALE_MAP;
export const ANDROID_METADATA_LOCALE_MAP = ANDROID_LOCALE_MAP;

/** `asc` device types, one for each gallery the App Store takes. */
export const IOS_DEVICE_TYPE = {
  phone: 'IPHONE_69',
  // Open on its side, 2853 × 2007, which `asc` resolves to APP_IPHONE_DUO.
  duo: 'IPHONE_DUO',
  ipad: 'IPAD_PRO_3GEN_129',
};

/**
 * `gplay` image types, as a list for each device. Play keeps 7-inch and 10-inch tablets
 * apart and wants both, so one set of tablet art goes to each.
 */
export const ANDROID_IMAGE_TYPES = {
  android: ['phoneScreenshots'],
  tablet: ['sevenInchScreenshots', 'tenInchScreenshots'],
  feature: ['featureGraphic'],
  icon: ['icon'],
};

/** Play takes 8 screenshots a gallery, the App Store 10. */
export const ANDROID_MAX_SCREENSHOTS = 8;
export const IOS_MAX_SCREENSHOTS = 10;

/** The feature graphic and the icon are single slots: a second image would replace the first. */
export const ANDROID_MAX_IMAGES = {
  android: ANDROID_MAX_SCREENSHOTS,
  tablet: ANDROID_MAX_SCREENSHOTS,
  feature: 1,
  icon: 1,
};

/** Play's icon is a listing image. The one inside the app never replaces it. */
export const ANDROID_ICON_FILE = 'public/assets/icons/play_store_512.png';
