import type { FeatureCopy, LandingCopy, LocaleMeta, LocaleModule, PanelCopy, PhoneStrings, SearchCopy } from './types';
import en from './en';
import ms from './ms';
import zh from './zh';

export type { FeatureCopy, LandingCopy, LocaleMeta, LocaleModule, PanelCopy, PhoneStrings, SearchCopy };

/** The three languages the app is in. */
export const LOCALE_MODULES: LocaleModule[] = [en, ms, zh];
export const ALL_LOCALE_CODES: string[] = LOCALE_MODULES.map((m) => m.meta.code);

const by = <T,>(pick: (m: LocaleModule) => T): Record<string, T> =>
  Object.fromEntries(LOCALE_MODULES.map((m) => [m.meta.code, pick(m)]));
export const LOCALE_META = by((m) => m.meta);
export const PHONE_STRINGS = by((m) => m.phone);
export const SEARCH_COPY = by((m) => m.search);
export const FEATURE_COPY = by((m) => m.feature);
export const LANDING_COPY = by((m) => m.landing);
