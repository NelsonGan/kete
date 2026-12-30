/**
 * Store listing copy that is not a description. Why each word is here is in
 * docs/seo-aso-guide.md, which is where the research and its dates are.
 *
 * Plain ESM, so the Descriptions view, the uploads and the tests read the same strings.
 */

/** At most 30 characters in both stores. No JPJ, MyJPJ or BUDI95 in it. */
export const NAMES = {
  en: 'Kete: Roadtax, Petrol & EV',
  ms: 'Kete: Kereta, Motor & Roadtax',
  zh: 'Kete：路税、打油、电动车',
};

/** App Store subtitle, at most 30 characters. */
export const SUBTITLES = {
  en: 'Car service & maintenance log',
  ms: 'Rekod minyak, servis & EV',
  zh: '汽车和摩托车保养记录',
};

/**
 * App Store keywords: at most 100 characters, no space after a comma, and no word that
 * is already in the name or subtitle. Words do not combine across languages, so a
 * phrase has to be whole within one of them.
 */
export const KEYWORDS = {
  en: 'road,tax,calculator,reminder,fuel,price,tracker,insurance,motorcycle,vehicle,malaysia,charging,toll',
  ms: 'cukai,jalan,insurans,motosikal,harga,petrol,kalkulator,hitam,tayar,bateri,cas,tol,kos,jadual,log',
  zh: '油价,马来西亚,充电,保险,油耗,提醒,过路费,洗车,计算器,车险,轮胎',
};

/** App Store promotional text, at most 170 characters. It does not affect ranking. */
export const PROMOTIONAL_TEXT = {
  en: 'Log petrol, charging, service, washes and tolls, see the cost per kilometre, and get a reminder before your roadtax runs out. In English, Malay and Chinese.',
  ms: 'Rekod minyak, cas EV, servis, cuci dan tol, lihat kos sekilometer, dan terima peringatan sebelum roadtax tamat.',
  zh: '记录打油、充电、保养、洗车和过路费，查看每公里费用，路税到期前会提醒您。有中文、英文和马来文。',
};

/** Play's short description, at most 80 characters. Play has no keyword field. */
export const PLAY_SHORT_DESCRIPTIONS = {
  en: 'Car and motorcycle log: petrol, EV charging, service, roadtax and insurance.',
  ms: 'Rekod servis kereta dan motor, minyak, cas EV, roadtax dan insurans.',
  zh: '汽车和摩托车保养记录：打油、充电、路税、保险和每周油价。',
};

/** Store locales that differ from the language they are sent with. None do today. */
export const IOS_STORE_OVERRIDES = {};
export const ANDROID_STORE_OVERRIDES = {};
