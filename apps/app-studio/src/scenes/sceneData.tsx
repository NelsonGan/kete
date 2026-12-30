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

/** Where each set of captures lives. All of them hold the same seven files a language. */
export const CAPTURES = {
  phone: 'screenshots-iphone',
  duo: 'screenshots-iphone-duo',
  ipad: 'screenshots-ipad',
  android: 'screenshots-android',
} as const;
export type Gallery = keyof typeof CAPTURES;

/**
 * The story, in order. The first three can show in store search results, so they are
 * what Kete does that a plain service log does not: the quota, road tax, and the pump.
 */
export function getScenes(locale: string, gallery: Gallery = 'phone'): SceneConfig[] {
  const t = PHONE_STRINGS[locale] ?? PHONE_STRINGS.en;
  const p = `/assets/${CAPTURES[gallery]}/${locale in PHONE_STRINGS ? locale : 'en'}`;
  const onYellow = { background: C.yellow, textColor: C.ink, tickColor: C.ink };
  const onDark = { textColor: C.surface, tickColor: C.surface };
  const tall = gallery === 'phone' || gallery === 'android';
  return [
    { id: '01-dash', headline: t.dash.h, screenshot: `${p}/1-dash.png`, ...onYellow, panorama: 0 },
    { id: '02-cover', headline: t.cover.h, screenshot: `${p}/2-cover.png`, ...onYellow, panorama: 1 },
    { id: '03-fuel', headline: t.fuel.h, screenshot: `${p}/3-fuel.png`, ...onYellow, panorama: 2 },
    { id: '04-ev', headline: t.ev.h, screenshot: `${p}/4-ev.png`, background: '#0F4FC0', ...onDark },
    { id: '05-moto', headline: t.moto.h, screenshot: `${p}/5-moto.png`, background: '#2A3038', ...onDark },
    { id: '06-care', headline: t.care.h, screenshot: `${p}/6-care.png`, background: C.care, ...onDark },
    { id: '07-month', headline: t.month.h, screenshot: `${p}/7-month.png`, background: C.toll, ...onDark },
    // Drawn for a tall canvas, so only the two phone galleries end on it.
    ...(tall
      ? [{ id: '08-panel', headline: '', screenshot: '', background: C.canvas, textColor: C.ink, tickColor: C.ink, panel: <BrandPanel t={t.panel} /> }]
      : []),
  ];
}
