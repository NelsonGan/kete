/**
 * The page in English. `ms.ts` is the same page in Malay, and is written, not
 * translated. `<b>` is what matters in a sentence, and `<i>name</i>` a tile in it.
 */
export const en = {
  title: 'Kete app: petrol, EV, service and roadtax in one place',
  description:
    'Know what your car or motorcycle really costs. Petrol, EV charging, real km/L, service, roadtax, tolls and BUDI95 litres in one app for Malaysian drivers.',
  skip: 'Skip to the page',
  other: 'Bahasa Malaysia',
  heading: 'Know what your ride really costs.',
  lede: 'Petrol, charging, service, road tax, washes and tolls in one app, for cars, motorcycles and EVs.',
  soon: 'Coming to iPhone and Android',

  dial: {
    fuel: '<b>Petrol</b> a month, about',
    diesel: '<b>Diesel</b> a month, about',
    charge: '<b>Charging</b> a month, about',
    plate: 'Number plate',
    plateHint: 'Type yours',
    turn: 'Drag to turn it round',
    turnLeft: 'Turn left',
    turnRight: 'Turn right',
    km: 'Kilometres a month',
    spoken: '{km} km, {amount} a month',
    goes: 'The {name} should do about <b>{value} {unit}</b>, at <b>{rate}</b> {measure}.',
    litre: 'a litre',
    kwh: 'a kWh',
    past: 'Of that, <b>{litres} L</b> is past the BUDI95 limit of {quota} L, at {rate}.',
  },
  rig: {
    which: 'Which one is yours?',
    paint: 'Paint',
    any: 'Any colour',
    paints: {
      white: 'White',
      silver: 'Silver',
      graphite: 'Graphite',
      black: 'Black',
      red: 'Red',
      blue: 'Blue',
      orange: 'Orange',
      yellow: 'Yellow',
      green: 'Green',
      brown: 'Brown',
    },
    pump: 'At the pump',
    plug: 'Where do you charge most?',
    supplies: {
      budi: 'With BUDI',
      market: 'Market price',
      home: 'Home',
      ac: 'Mall, office',
      dc: 'Fast charger',
    },
  },

  receipt: {
    heading: 'The rest only you know.',
    body: 'Pump prices, road tax and what parts usually cost are published, so this page can print them. Your tolls, parking, washes and insurance are not. Log those in Kete and it adds up the whole month, down to the sen for each kilometre.',
    driven: '{km} km a month',
    fuel: '{grade}, {units} L',
    charge: '{units} kWh',
    at: 'At {rate}',
    past: 'Past the BUDI95 limit, {units} L',
    care: 'Tyres, oil and parts',
    careDetail: 'Spread over their life',
    tax: 'Road tax',
    taxDetail: '{amount} a year, {region}',
    insurance: 'Insurance',
    toll: 'Toll and parking',
    wash: 'Washes',
    yours: 'Yours to add',
    total: 'So far',
    each: 'Cost to drive',
    senKm: '{sen} sen a km',
    estimate: 'An estimate, from published rates.',
    regions: { peninsular: 'Peninsular', sabah: 'Sabah', sarawak: 'Sarawak' },
  },

  say: 'Log a fill and Kete works out your <i>gauge-fill</i> <b>real km/L</b> and how much <i>gas-pump-fill</i> <b>BUDI95</b> is left. It counts down to the next <i>wrench-fill</i> <b>service</b>, and to <i>shield-check-fill</i> <b>road tax and insurance</b>. It keeps every <i>letter-circle-p-fill</i> <b>toll and parking</b>, <i>drop-fill</i> <b>wash</b> and <i>charging-station-fill</i> <b>charge</b>, holds your <i>file-text-fill</i> <b>papers</b>, adds up a <i>briefcase-fill</i> <b>work claim</b>, and prices the drive <i>road-horizon-fill</i> <b>balik kampung</b>.',

  shots: {
    heading: 'Inside the app',
    body: 'Real screens. The vehicles and amounts in them are made up.',
    list: [
      ['dash', 'Dash', 'What is left, and what is due'],
      ['logbook', 'Logbook', 'Every fill, toll and wash, by odometer'],
      ['care', 'Care', 'What needs doing, and where'],
      ['charge', 'Charging', 'Laid out like the charger’s own screen'],
      ['claims', 'Work claims', 'Mileage and toll, ready to send'],
      ['papers', 'Glovebox', 'Road tax and licence, with no signal'],
    ],
  },

  pump: {
    heading: 'At the pump',
    from: 'RM a litre, from {date}',
    budi95: 'RON95 with BUDI',
    ron97: 'RON97',
    diesel: 'Diesel with BUDI',
    market: 'Market price {price}',
    noBudi: 'Market price',
    source: 'Prices from the Ministry of Finance, through <a>data.gov.my</a>.',
  },

  answers: {
    heading: 'Before you ask',
    list: [
      ['When is it out?', 'There is no date yet. The store links will be on this page.'],
      [
        'What does it cost?',
        'Logging by hand, reminders and every calculator are free. Kete Pro is a subscription for more photo reading, more vehicles, sharing a garage and exports.',
      ],
      [
        'Do I have to type everything?',
        'No. Take a photo of the pump, the odometer or a receipt, or say “full tank, RM60”. Leave out the odometer and Kete guesses, and marks it as a guess.',
      ],
      [
        'Can it renew my roadtax?',
        'No. It tells you from two months before that you can renew, and again before it runs out. You renew with JPJ or an authorised agent.',
      ],
      [
        'Is the BUDI95 figure official?',
        'No. It is an estimate from the fills you log. Your official balance is on the <a>BUDI Madani portal</a>.',
      ],
    ] as [string, string][],
  },

  end: {
    heading: 'Coming to iPhone and Android.',
    body: 'Not in the stores yet. The links will be here when it is.',
    top: 'Try another ride',
  },
  foot: {
    independent:
      'Kete is an independent app. It is not affiliated with or endorsed by JPJ, the Ministry of Finance or any government agency.',
    sources:
      'Vehicles by JPJ registrations on data.gov.my. Maps © OpenStreetMap contributors. This site sets no cookies.',
    privacy: 'Privacy',
    terms: 'Terms',
    help: 'Help',
  },
  months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
}
export type Copy = typeof en
