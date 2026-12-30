import type { ReactNode } from 'react';
import { BrandPanel } from '../components/BrandPanel';
import { C } from '../components/tokens';
import { PHONE_STRINGS } from './locales';

/** One gallery frame: a headline over a real screen of the app. */
export interface SceneConfig {
  id: string;
  headline: string;
  screenshot: string;
  background: string;
  textColor: string;
  tickColor: string;
  /** Replaces the phone on the frame that has none. */
  panel?: ReactNode;
  /** Frames 01 to 03 are one picture cut into three. */
  panorama?: number;
}

/** Where each set of captures lives. All of them hold the same eight files a language. */
export const CAPTURES = {
  phone: 'screenshots-iphone',
  duo: 'screenshots-iphone-duo',
  ipad: 'screenshots-ipad',
  android: 'screenshots-android',
} as const;
export type Gallery = keyof typeof CAPTURES;

/**
 * The story, in order. The first three can show in store search results, so they are
 * the home with the car's km/L, everything Kete keeps, and service. The home is captured
 * with BUDI95 off: the quota is an estimate, and not what the app is for.
 */
export function getScenes(locale: string, gallery: Gallery = 'phone'): SceneConfig[] {
  const t = PHONE_STRINGS[locale] ?? PHONE_STRINGS.en;
  const p = `/assets/${CAPTURES[gallery]}/${locale in PHONE_STRINGS ? locale : 'en'}`;
  const onYellow = { background: C.yellow, textColor: C.ink, tickColor: C.ink };
  const onDark = { textColor: C.surface, tickColor: C.surface };
  const tall = gallery === 'phone' || gallery === 'android';
  const story: SceneConfig[] = [
    { id: 'home', headline: t.home.h, screenshot: `${p}/1-dash.png`, ...onYellow },
    // Drawn for a tall canvas, so only the two phone galleries have it.
    ...(tall
      ? [{ id: 'panel', headline: '', screenshot: '', ...onYellow, panel: <BrandPanel t={t.panel} /> }]
      : []),
    { id: 'care', headline: t.care.h, screenshot: `${p}/6-care.png`, ...onYellow },
    { id: 'logbook', headline: t.logbook.h, screenshot: `${p}/8-logbook.png`, background: C.wash, ...onDark },
    { id: 'cover', headline: t.cover.h, screenshot: `${p}/2-cover.png`, background: C.cover, ...onDark },
    { id: 'fuel', headline: t.fuel.h, screenshot: `${p}/3-fuel.png`, background: C.care, ...onDark },
    { id: 'ev', headline: t.ev.h, screenshot: `${p}/4-ev.png`, background: '#0F4FC0', ...onDark },
    { id: 'moto', headline: t.moto.h, screenshot: `${p}/5-moto.png`, background: '#2A3038', ...onDark },
    // The ninth, and Play takes eight.
    ...(gallery === 'android'
      ? []
      : [{ id: 'month', headline: t.month.h, screenshot: `${p}/7-month.png`, background: C.toll, ...onDark }]),
  ];
  // The number is in the file name, which is the order the stores show them in.
  return story.map((scene, i) => ({
    ...scene,
    id: `${String(i + 1).padStart(2, '0')}-${scene.id}`,
    ...(tall && i < 3 ? { panorama: i } : {}),
  }));
}
