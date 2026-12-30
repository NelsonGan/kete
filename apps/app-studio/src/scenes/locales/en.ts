import type { LocaleModule } from './types';

/** The source. Say what the screen shows: no slogans, no prices, and the BUDI figure is an estimate. */
const en: LocaleModule = {
  meta: { code: 'en', flag: '🇬🇧', label: 'English' },
  phone: {
    dash: { h: 'BUDI95 litres left,\nestimated' },
    cover: { h: 'Roadtax and\ninsurance countdown' },
    fuel: { h: 'Log a fill\nat the pump' },
    ev: { h: 'Charging cost\nfor your EV' },
    moto: { h: 'For your\nmotorcycle too' },
    care: { h: 'Service and parts\ndue next' },
    month: { h: 'What each\nmonth costs' },
    panel: {
      title: 'What Kete\nkeeps for you',
      fuel: { t: 'Petrol', b: 'Litres, price and km per litre' },
      charge: { t: 'EV charging', b: 'At home or outside, and the cost per km' },
      care: { t: 'Service', b: 'What was done, and what is due next' },
      cover: { t: 'Roadtax and insurance', b: 'A reminder before they run out' },
      other: { t: 'Tolls, parking and washes', b: 'All in the cost of the month' },
    },
  },
  search: { headline: 'Snap the pump,\nlog the fill', camera: 'PUMP, ODOMETER OR RECEIPT', scanning: 'Reading the pump' },
  feature: { title: 'Petrol, service\nand roadtax' },
  landing: { title: 'A logbook for your car or motorcycle', subtitle: 'Petrol, EV charging, service, roadtax and insurance. Made for Malaysia.' },
};

export default en;
