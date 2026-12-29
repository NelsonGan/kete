import type { Copy } from './en.ts'

/** Halaman yang sama dalam Bahasa Malaysia. */
export const ms: Copy = {
  title: 'Aplikasi Kete: kos minyak, cas EV, servis dan roadtax',
  description:
    'Log minyak, cas EV, km/L sebenar, servis, roadtax, tol dan liter BUDI95 untuk kereta atau motor anda di Malaysia. Akan datang ke iPhone dan Android.',
  skip: 'Terus ke halaman',
  languages: 'Bahasa',
  heading: 'Lihat kos kenderaan anda sebulan',
  lede: 'Aplikasi untuk kereta, motor dan EV di Malaysia.',
  soon: 'Akan datang ke iPhone dan Android',
  storeBadge: 'Akan datang',
  storeLines: ['Muat turun di', 'Dapatkan di'],
  date: '{day} {month}',
  months: ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'],
  sen: 'sen',

  dial: {
    fuel: '<b>Minyak</b> sebulan, lebih kurang',
    diesel: '<b>Diesel</b> sebulan, lebih kurang',
    charge: '<b>Cas</b> sebulan, lebih kurang',
    plate: 'Nombor plat',
    plateHint: 'Taip plat anda',
    turn: 'Seret untuk pusingkannya',
    km: 'Kilometer sebulan',
    spoken: '{km} km, {amount} sebulan',
    goes: 'Anggaran untuk {name}: <b>{value} {unit}</b>, pada <b>{rate}</b> {measure}.',
    /** For a model the maker gives no figure for. */
    typical: {
      car: 'Dikira untuk kereta biasa, <b>{value} {unit}</b> pada <b>{rate}</b> {measure}.',
      motorcycle:
        'Dikira untuk motosikal biasa, <b>{value} {unit}</b> pada <b>{rate}</b> {measure}.',
    },
    litre: 'seliter',
    kwh: 'setiap kWh',
    past: 'Lebih kurang <b>{litres} L</b> daripadanya melebihi had BUDI {quota} L, pada {rate}.',
  },
  rig: {
    which: 'Kenderaan',
    year: 'Tahun',
    engine: 'Enjin',
    paint: 'Cat',
    any: 'Mana-mana warna',
    paints: {
      white: 'Putih',
      silver: 'Perak',
      graphite: 'Kelabu gelap',
      black: 'Hitam',
      red: 'Merah',
      blue: 'Biru',
      orange: 'Jingga',
      yellow: 'Kuning',
      green: 'Hijau',
      brown: 'Perang',
    },
    pump: 'Harga di pam',
    plug: 'Dicas di',
    supplies: {
      budi: 'Dengan BUDI',
      market: 'Harga pasaran',
      home: 'Rumah',
      ac: 'Mall, pejabat',
      dc: 'Pengecas pantas',
    },
  },

  picker: {
    field: 'Jenama dan model',
    title: 'Pilih kenderaan',
    search: 'Cari',
    placeholder: 'Myvi, Vios, Y15ZR',
    car: 'Kereta',
    motorcycle: 'Motosikal',
    all: 'Semua jenama',
    count: '{count} model',
    none: 'Tiada yang sepadan',
    close: 'Tutup',
    failed: 'Senarai tidak dapat dimuatkan. Cuba lagi.',
  },

  receipt: {
    heading: 'Jumlah kos sebulan',
    body: 'Kos yang kosong boleh direkod dalam Kete.',
    driven: '{km} km sebulan',
    diesel: 'Diesel',
    fuel: '{grade}, {units} L',
    charge: '{units} kWh',
    at: 'Pada {rate}',
    atKwh: 'Pada {rate}',
    past: 'Melebihi had BUDI, {units} L',
    care: 'Tayar, minyak hitam, alat ganti',
    careEv: 'Tayar dan alat ganti',
    careDetail: 'Purata mengikut jangka hayat',
    tax: 'Cukai jalan',
    taxDetail: '{amount} setahun, {region}',
    insurance: 'Insurans',
    toll: 'Tol dan parkir',
    wash: 'Cucian',
    yours: 'Dibiarkan kosong',
    total: 'Jumlah kecil',
    each: 'Kos memandu',
    senKm: '{sen} sen sekilometer',
    estimate: 'Anggaran, daripada kadar yang diterbitkan.',
    regions: { peninsular: 'Semenanjung', sabah: 'Sabah', sarawak: 'Sarawak' },
  },

  logs: {
    heading: 'Apa yang boleh direkod',
    body: 'Kete kira km/L, kos sekilometer dan anggaran baki BUDI95 anda.',
    tiles: {
      fuel: 'Minyak',
      charge: 'Cas',
      care: 'Servis',
      cover: 'Cukai jalan dan insurans',
      toll: 'Tol dan parkir',
      wash: 'Cucian',
      papers: 'Dokumen',
      work: 'Tuntutan kerja',
    },
  },

  shots: {
    heading: 'Skrin aplikasi',
    body: 'Kenderaan dan jumlah ialah contoh.',
    list: [
      ['dash', 'Utama', 'Anggaran baki BUDI95 dan servis'],
      ['care', 'Penjagaan', 'Bahagian yang perlu diservis'],
      ['month', 'Sebulan', 'Belanja mengikut hari dan jenis'],
      ['nearby', 'Sekitar', 'Stesen minyak, cuci dan bengkel'],
      ['trip', 'Balik kampung', 'Minyak dan tol ke setiap bandar'],
      ['add', 'Tambah', 'Isi minyak, cuci, servis, tol'],
    ],
  },

  pump: {
    heading: 'Harga minyak',
    from: 'RM seliter, dari {date}',
    budi95: 'RON95 dengan BUDI',
    ron97: 'RON97',
    diesel: 'Diesel dengan BUDI',
    market: 'Harga pasaran {price}',
    noBudi: 'Harga pasaran',
    source: 'Harga daripada Kementerian Kewangan, melalui <a>data.gov.my</a>.',
  },

  answers: {
    heading: 'Soalan',
    list: [
      [
        'Berapa harganya?',
        'Log, peringatan dan kalkulator adalah percuma. Kete Pro ialah langganan untuk lebih banyak bacaan foto, kenderaan, perkongsian dan eksport.',
      ],
      ['Boleh baca resit?', 'Boleh, daripada foto resit, pam atau odometer.'],
      [
        'Boleh baharui roadtax?',
        'Tidak, ia hanya mengingatkan. Pembaharuan dibuat dengan JPJ atau ejen yang sah.',
      ],
      [
        'Adakah angka BUDI95 itu rasmi?',
        'Tidak, ia anggaran. Baki rasmi ada di <a>portal BUDI Madani</a>.',
      ],
    ],
  },

  contact: {
    heading: 'Lapor masalah atau cadang ciri baharu',
    body: 'Di pelayan Discord kami, kami menjawab soalan dan memutuskan apa yang dibina seterusnya.',
    discord: 'Buka Discord',
    email: 'Untuk akaun atau bayaran, guna <a>borang hubungi kami</a>.',
  },

  write: {
    title: 'Hubungi kami',
    pageTitle: 'Hubungi Kete',
    description:
      'Hubungi Kete tentang masalah, ciri baharu, akaun, bayaran atau privasi anda, melalui borang, e-mel atau Discord.',
    lede: 'Untuk masalah, ciri baharu, akaun, bayaran atau privasi.',
    name: 'Nama',
    email: 'E-mel',
    message: 'Mesej',
    placeholder: 'Apa yang berlaku, dan apa yang anda jangka',
    send: 'Buka dalam aplikasi e-mel',
    note: 'Borang ini mengisi e-mel untuk anda hantar. Laman ini tidak menyimpan apa yang anda taip.',
    opened:
      'Hantar dari aplikasi e-mel anda. Jika tiada apa yang terbuka, tulis kepada <a>support@kete.my</a>.',
    mail: 'E-mel',
    chat: 'Discord',
    chatBody: 'Lapor masalah, cadang ciri baharu atau tanya soalan.',
  },

  end: {
    heading: 'Kete untuk iPhone dan Android',
    top: 'Tukar kenderaan',
  },
  foot: {
    independent:
      'Kete ialah aplikasi bebas. Ia tidak bergabung dengan atau disahkan oleh JPJ, Kementerian Kewangan atau mana-mana agensi kerajaan.',
    sources:
      'Senarai kenderaan daripada pendaftaran JPJ di data.gov.my. Peta © penyumbang OpenStreetMap. Laman ini tidak menggunakan kuki. Kenderaan yang anda pilih dan nombor plat yang anda taip disimpan dalam pelayar ini sahaja.',
    privacy: 'Privasi',
    terms: 'Terma',
  },
}
