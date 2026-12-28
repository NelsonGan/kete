import type { Language } from '../site.ts'

/**
 * The page in English. `ms.ts` and `zh.ts` are the same page, written and not
 * translated. `<b>` is what matters in a sentence, and `<i>name</i>` a tile in it.
 */
export const en = {
  title: 'Kete app: petrol, EV, service and roadtax costs',
  description:
    'Log petrol, EV charging, real km/L, service, roadtax, tolls and BUDI95 litres for your car or motorcycle in Malaysia. Coming to iPhone and Android.',
  skip: 'Skip to the page',
  languages: 'Language',
  heading: 'See what your vehicle costs a month',
  lede: 'Kete is an app for logging petrol, charging, service, road tax, washes and tolls. It works for cars, motorcycles and EVs in Malaysia.',
  soon: 'Coming to iPhone and Android',
  date: '{day} {month}',
  months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  sen: 'sen',

  dial: {
    fuel: '<b>Petrol</b> a month, about',
    diesel: '<b>Diesel</b> a month, about',
    charge: '<b>Charging</b> a month, about',
    plate: 'Number plate',
    plateHint: 'Type your plate',
    turn: 'Drag to turn it round',
    km: 'Kilometres a month',
    spoken: '{km} km, {amount} a month',
    goes: 'The {name} should do about <b>{value} {unit}</b>, at <b>{rate}</b> {measure}.',
    goesEv: 'The {name} should do about <b>{value} {unit}</b>, at <b>{rate}</b> {measure}.',
    litre: 'a litre',
    kwh: 'a kWh',
    past: 'About <b>{litres} L</b> of it is past the BUDI95 limit of {quota} L, at {rate}.',
  },
  rig: {
    which: 'Vehicle',
    paint: 'Paint',
    any: 'Any colour',
    paints: {
      white: 'White',
      silver: 'Silver',
      graphite: 'Dark grey',
      black: 'Black',
      red: 'Red',
      blue: 'Blue',
      orange: 'Orange',
      yellow: 'Yellow',
      green: 'Green',
      brown: 'Brown',
    },
    pump: 'Pump price',
    plug: 'Charged at',
    supplies: {
      budi: 'With BUDI',
      market: 'Market price',
      home: 'Home',
      ac: 'Mall, office',
      dc: 'Fast charger',
    },
  },

  receipt: {
    heading: 'What the month adds up to',
    body: 'Fuel, parts and road tax are worked out here from published prices. Insurance, tolls, parking and washes are blank. Log them in Kete and it totals the month and the cost of each kilometre.',
    driven: '{km} km a month',
    diesel: 'Diesel',
    fuel: '{grade}, {units} L',
    charge: '{units} kWh',
    at: 'At {rate}',
    atKwh: 'At {rate}',
    past: 'Past the BUDI95 limit, {units} L',
    care: 'Tyres, oil and parts',
    careEv: 'Tyres and parts',
    careDetail: 'Averaged over how long they last',
    tax: 'Road tax',
    taxDetail: '{amount} a year, {region}',
    insurance: 'Insurance',
    toll: 'Toll and parking',
    wash: 'Washes',
    yours: 'Left blank',
    total: 'Subtotal',
    each: 'Cost to drive',
    senKm: '{sen} sen a km',
    estimate: 'An estimate, from published rates.',
    regions: { peninsular: 'Peninsular', sabah: 'Sabah', sarawak: 'Sarawak' },
  },

  say: 'Kete works out your <i>gauge-fill</i> <b>real km/L</b> from one full tank to the next, and about how much <i>gas-pump-fill</i> <b>BUDI95</b> is left. It reminds you when <i>wrench-fill</i> <b>service</b>, <i>shield-check-fill</i> <b>road tax and insurance</b> are due. It keeps <i>letter-circle-p-fill</i> <b>toll and parking</b>, <i>drop-fill</i> <b>washes</b> and <i>charging-station-fill</i> <b>charges</b> in one logbook, with photos of your <i>file-text-fill</i> <b>papers</b>. It makes a PDF of your <i>briefcase-fill</i> <b>work claims</b>, and works out petrol and toll for <i>road-horizon-fill</i> <b>balik kampung</b>.',

  shots: {
    heading: 'Screens from the app',
    body: 'The vehicles and amounts in them are made up.',
    /** Whose screens they are. */
    from: 'en' as Language,
    list: [
      ['dash', 'Dash', 'Estimated BUDI95 left, and what is due'],
      ['logbook', 'Logbook', 'Fills, tolls and washes, newest first'],
      ['care', 'Care', 'Which parts are due'],
      ['charge', 'Charging', 'Amount, kWh and battery'],
      ['claims', 'Work claims', 'Mileage and toll for the month'],
      ['papers', 'Glovebox', 'Road tax, licence and insurance'],
    ] as [id: string, title: string, detail: string][],
  },

  pump: {
    heading: 'Pump prices',
    from: 'RM a litre, from {date}',
    budi95: 'RON95 with BUDI',
    ron97: 'RON97',
    diesel: 'Diesel with BUDI',
    market: 'Market price {price}',
    noBudi: 'Market price',
    source: 'Prices from the Ministry of Finance, through <a>data.gov.my</a>.',
  },

  answers: {
    heading: 'Questions',
    list: [
      [
        'What does it cost?',
        'Logging by hand, reminders and every calculator are free. Kete Pro is a subscription for more photo reading, more vehicles, sharing a garage and exports.',
      ],
      [
        'Which vehicles are in it?',
        'Cars, motorcycles and EVs registered in Malaysia. A model that is not listed can be typed in.',
      ],
      [
        'Can it read a receipt?',
        'Yes. Take a photo of the pump, the odometer or a receipt, then check what it read. You can also say “full tank, RM60”. If you leave out the odometer, Kete estimates it and marks it as an estimate.',
      ],
      [
        'Can it renew my roadtax?',
        'No. It reminds you when you can renew, two months before the date, and again before it runs out. Renewal is with JPJ or an authorised agent.',
      ],
      [
        'Is the BUDI95 figure official?',
        'No. It is an estimate from the fills you log. The official balance is on the <a>BUDI Madani portal</a>.',
      ],
    ] as [string, string][],
  },

  end: {
    heading: 'Coming to iPhone and Android',
    body: 'It is not in the stores yet. The links will be on this page.',
    top: 'Change the vehicle',
  },
  foot: {
    independent:
      'Kete is an independent app. It is not affiliated with or endorsed by JPJ, the Ministry of Finance or any government agency.',
    sources:
      'Vehicle list from JPJ registrations on data.gov.my. Maps © OpenStreetMap contributors. This site sets no cookies.',
    privacy: 'Privacy',
    terms: 'Terms',
    help: 'Help',
  },
}
export type Copy = typeof en
