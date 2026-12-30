import type { LocaleModule } from './types';

/** The source. Say what the screen shows: no slogans, no prices. */
const en: LocaleModule = {
  meta: { code: 'en', flag: '🇬🇧', label: 'English' },
  phone: {
    home: { h: 'Track your\nfuel efficiency' },
    logbook: { h: 'See your km/L\nfor every fill' },
    cover: { h: 'Roadtax and\ninsurance countdown' },
    fuel: { h: 'Log a fill\nat the pump' },
    ev: { h: 'Charging cost\nfor your EV' },
    moto: { h: 'For your\nmotorcycle too' },
    care: { h: 'Track service\nand parts' },
    month: { h: 'What each\nmonth costs' },
    panel: {
      title: 'What Kete\nkeeps for you',
      fuel: { t: 'Fuel efficiency', b: 'Km per litre, from every full tank' },
      charge: { t: 'EV charging', b: 'At home or outside, and the cost per km' },
      care: { t: 'Service', b: 'What was done, and what is due next' },
      cover: { t: 'Roadtax and insurance', b: 'A reminder before they run out' },
      other: { t: 'Tolls, parking and washes', b: 'All in the cost of the month' },
    },
  },
  feature: { title: 'Petrol, service\nand roadtax' },
  landing: { title: 'A logbook for your car or motorcycle', subtitle: 'Petrol, EV charging, service, roadtax and insurance. Made for Malaysia.' },
};

export default en;
