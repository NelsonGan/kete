/** Shared types for the locale registry. English is the source of every other one. */

export interface SceneCopy {
  /** Two lines, split with \n. */
  h: string;
}

/** The last frame, which has no phone in it. */
export interface PanelCopy {
  title: string;
  fuel: { t: string; b: string };
  charge: { t: string; b: string };
  care: { t: string; b: string };
  cover: { t: string; b: string };
  other: { t: string; b: string };
}

export interface PhoneStrings {
  dash: SceneCopy;
  cover: SceneCopy;
  fuel: SceneCopy;
  ev: SceneCopy;
  moto: SceneCopy;
  care: SceneCopy;
  month: SceneCopy;
  panel: PanelCopy;
}

/** App Store Search video: a headline of two lines and what the camera says. */
export interface SearchCopy {
  headline: string;
  camera: string;
  scanning: string;
}

export interface FeatureCopy {
  /** Two lines, split with \n. */
  title: string;
}

export interface LandingCopy {
  title: string;
  subtitle: string;
}

export interface LocaleMeta {
  code: string;
  flag: string;
  label: string;
}

export interface LocaleModule {
  meta: LocaleMeta;
  phone: PhoneStrings;
  search: SearchCopy;
  feature: FeatureCopy;
  landing: LandingCopy;
}
