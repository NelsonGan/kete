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
  lede: 'An app for cars, motorcycles and EVs in Malaysia.',
  /** On the picture a shared link shows. The page has the two stores instead. */
  soon: 'Coming to iPhone and Android',
  /** The badge on each store. */
  storeBadge: 'Coming soon',
  /** Above the name of each store. */
  storeLines: ['Download on the', 'Get it on'] as [apple: string, google: string],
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
    /** For a model the maker gives no figure for. */
    typical: {
      car: 'Worked out for a typical car, <b>{value} {unit}</b> at <b>{rate}</b> {measure}.',
      motorcycle:
        'Worked out for a typical motorcycle, <b>{value} {unit}</b> at <b>{rate}</b> {measure}.',
    },
    litre: 'a litre',
    kwh: 'a kWh',
    past: 'About <b>{litres} L</b> of it is past the BUDI limit of {quota} L, at {rate}.',
  },
  rig: {
    which: 'Vehicle',
    year: 'Year',
    engine: 'Engine',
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

  picker: {
    field: 'Brand and model',
    title: 'Choose a vehicle',
    search: 'Search',
    placeholder: 'Myvi, Vios, Y15ZR',
    car: 'Car',
    motorcycle: 'Motorcycle',
    all: 'All brands',
    count: '{count} models',
    none: 'Nothing matches',
    close: 'Close',
    failed: 'The list did not load. Try again.',
  },

  receipt: {
    heading: 'What the month adds up to',
    body: 'The blank lines are the ones you log in the app.',
    driven: '{km} km a month',
    diesel: 'Diesel',
    fuel: '{grade}, {units} L',
    charge: '{units} kWh',
    at: 'At {rate}',
    atKwh: 'At {rate}',
    past: 'Past the BUDI limit, {units} L',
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

  logs: {
    heading: 'What you can log',
    body: 'Kete works out your km/L, the cost of a kilometre and about how much BUDI95 is left.',
    tiles: {
      fuel: 'Petrol',
      charge: 'Charging',
      care: 'Service',
      cover: 'Road tax and insurance',
      toll: 'Toll and parking',
      wash: 'Washes',
      papers: 'Papers',
      work: 'Work claims',
    },
  },

  shots: {
    heading: 'Screens from the app',
    body: 'Vehicles and amounts are examples.',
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
        'Logging, reminders and calculators are free. Kete Pro is a subscription for more photo reading, vehicles, sharing and exports.',
      ],
      ['Can it read a receipt?', 'Yes, from a photo of the receipt, the pump or the odometer.'],
      [
        'Can it renew my roadtax?',
        'No, it reminds you. Renewal is with JPJ or an authorised agent.',
      ],
      [
        'Is the BUDI95 figure official?',
        'No, it is an estimate. The official balance is on the <a>BUDI Madani portal</a>.',
      ],
    ] as [string, string][],
  },

  contact: {
    heading: 'Report a bug or suggest a feature',
    body: 'We answer questions on our Discord server and decide there what to build next.',
    discord: 'Open Discord',
    email: 'For your account or a payment, use the <a>contact form</a>.',
  },

  /** The contact page. */
  write: {
    title: 'Contact',
    pageTitle: 'Contact Kete',
    description:
      'Contact Kete about a bug, a feature, your account, a payment or your privacy, by form, email or Discord.',
    lede: 'For bugs, features, your account, payments or privacy.',
    name: 'Name',
    email: 'Email',
    message: 'Message',
    placeholder: 'What happened, and what you expected',
    send: 'Open in your mail app',
    note: 'This fills in an email for you to send. The site keeps nothing you type.',
    opened: 'Send it from your mail app. If nothing opened, write to <a>support@kete.my</a>.',
    mail: 'Email',
    chat: 'Discord',
    chatBody: 'Report a bug, suggest a feature or ask a question.',
  },

  end: {
    heading: 'Kete for iPhone and Android',
    top: 'Change the vehicle',
  },
  foot: {
    independent:
      'Kete is an independent app. It is not affiliated with or endorsed by JPJ, the Ministry of Finance or any government agency.',
    sources:
      'Vehicle list from JPJ registrations on data.gov.my. Maps © OpenStreetMap contributors. This site sets no cookies. The vehicle you choose and the plate you type are kept only in this browser.',
    privacy: 'Privacy',
    terms: 'Terms',
  },
}
export type Copy = typeof en
