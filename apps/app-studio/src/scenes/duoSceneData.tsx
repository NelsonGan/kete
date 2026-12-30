import { getScenes, type SceneConfig } from './sceneData';

/** iPhone Duo, open on its side: the iPhone's story round its own captures. App Store only. */
export const getDuoScenes = (locale: string): SceneConfig[] => getScenes(locale, 'duo');
/** iPad Pro 13-inch, upright. */
export const getIPadScenes = (locale: string): SceneConfig[] => getScenes(locale, 'ipad');
/** A real Android phone, for Google Play. */
export const getAndroidScenes = (locale: string): SceneConfig[] => getScenes(locale, 'android');
