import type { Copy } from './en.ts'

/** Halaman yang sama dalam Bahasa Malaysia. */
export const ms: Copy = {
  title: 'Aplikasi Kete: minyak, cas EV, servis dan roadtax',
  description:
    'Tahu kos sebenar kereta dan motor anda. Minyak, cas EV, km/L sebenar, servis, roadtax, tol dan baki liter BUDI95 dalam satu aplikasi untuk pemandu Malaysia.',
  skip: 'Terus ke halaman',
  other: 'English',
  heading: 'Tahu kos sebenar kenderaan anda.',
  lede: 'Minyak, cas, servis, cukai jalan, cucian dan tol dalam satu aplikasi, untuk kereta, motor dan EV.',
  soon: 'Akan datang ke iPhone dan Android',

  dial: {
    fuel: '<b>Minyak</b> sebulan, lebih kurang',
    diesel: '<b>Diesel</b> sebulan, lebih kurang',
    charge: '<b>Cas</b> sebulan, lebih kurang',
    plate: 'Nombor plat',
    plateHint: 'Taip plat anda',
    turn: 'Seret untuk pusingkannya',
    turnLeft: 'Pusing ke kiri',
    turnRight: 'Pusing ke kanan',
    km: 'Kilometer sebulan',
    spoken: '{km} km, {amount} sebulan',
    goes: '{name} sepatutnya mencapai lebih kurang <b>{value} {unit}</b>, pada <b>{rate}</b> {measure}.',
    litre: 'seliter',
    kwh: 'setiap kWh',
    past: '<b>{litres} L</b> daripadanya melebihi had BUDI95 {quota} L, pada {rate}.',
  },
  rig: {
    which: 'Yang mana satu milik anda?',
    paint: 'Cat',
    any: 'Mana-mana warna',
    paints: {
      white: 'Putih',
      silver: 'Perak',
      graphite: 'Kelabu',
      black: 'Hitam',
      red: 'Merah',
      blue: 'Biru',
      orange: 'Jingga',
      yellow: 'Kuning',
      green: 'Hijau',
      brown: 'Perang',
    },
    pump: 'Di pam',
    plug: 'Selalu cas di mana?',
    supplies: {
      budi: 'Dengan BUDI',
      market: 'Harga pasaran',
      home: 'Rumah',
      ac: 'Mall, pejabat',
      dc: 'Pengecas pantas',
    },
  },

  receipt: {
    heading: 'Selebihnya hanya anda yang tahu.',
    body: 'Harga minyak, cukai jalan dan harga biasa alat ganti memang diterbitkan, jadi halaman ini boleh mencetaknya. Tol, parkir, cucian dan insurans anda tidak. Log semua itu dalam Kete dan ia kira kos sebulan, sampai ke sen untuk setiap kilometer.',
    driven: '{km} km sebulan',
    fuel: '{grade}, {units} L',
    charge: '{units} kWh',
    at: 'Pada {rate}',
    past: 'Melebihi had BUDI95, {units} L',
    care: 'Tayar, minyak hitam, alat ganti',
    careDetail: 'Dibahagi sepanjang hayatnya',
    tax: 'Cukai jalan',
    taxDetail: '{amount} setahun, {region}',
    insurance: 'Insurans',
    toll: 'Tol dan parkir',
    wash: 'Cucian',
    yours: 'Untuk anda isi',
    total: 'Setakat ini',
    each: 'Kos memandu',
    senKm: '{sen} sen sekilometer',
    estimate: 'Anggaran, daripada kadar yang diterbitkan.',
    regions: { peninsular: 'Semenanjung', sabah: 'Sabah', sarawak: 'Sarawak' },
  },

  say: 'Log satu isian dan Kete kira <i>gauge-fill</i> <b>km/L sebenar</b> anda serta baki <i>gas-pump-fill</i> <b>BUDI95</b>. Ia kira hari ke <i>wrench-fill</i> <b>servis</b> seterusnya, dan ke tarikh <i>shield-check-fill</i> <b>cukai jalan dan insurans</b>. Ia simpan setiap <i>letter-circle-p-fill</i> <b>tol dan parkir</b>, <i>drop-fill</i> <b>cucian</b> dan <i>charging-station-fill</i> <b>cas</b>, juga <i>file-text-fill</i> <b>dokumen</b> anda, jumlahkan <i>briefcase-fill</i> <b>tuntutan kerja</b>, dan kira kos <i>road-horizon-fill</i> <b>balik kampung</b>.',

  shots: {
    heading: 'Dalam aplikasi',
    body: 'Skrin sebenar. Kenderaan dan jumlah di dalamnya direka.',
    list: [
      ['dash', 'Utama', 'Apa yang tinggal, dan apa yang perlu dibuat'],
      ['care', 'Penjagaan', 'Apa yang perlu dijaga, dan di mana'],
      ['month', 'Sebulan', 'Ke mana duit pergi'],
      ['nearby', 'Sekitar', 'Minyak, cuci dan bengkel yang dekat'],
      ['trip', 'Balik kampung', 'Minyak dan tol sebelum bertolak'],
      ['add', 'Tambah', 'Ketik, ambil foto atau sebut sahaja'],
    ],
  },

  pump: {
    heading: 'Harga di pam',
    from: 'RM seliter, dari {date}',
    budi95: 'RON95 dengan BUDI',
    ron97: 'RON97',
    diesel: 'Diesel dengan BUDI',
    market: 'Harga pasaran {price}',
    noBudi: 'Harga pasaran',
    source: 'Harga daripada Kementerian Kewangan, melalui <a>data.gov.my</a>.',
  },

  answers: {
    heading: 'Sebelum anda tanya',
    list: [
      ['Bila boleh dimuat turun?', 'Belum ada tarikh. Pautan gedung aplikasi akan ada di sini.'],
      [
        'Berapa harganya?',
        'Log dengan tangan, peringatan dan semua kalkulator adalah percuma. Kete Pro ialah langganan untuk lebih banyak bacaan foto, lebih banyak kenderaan, berkongsi garaj dan eksport.',
      ],
      [
        'Kena taip semuanya?',
        'Tidak. Ambil foto pam, odometer atau resit, atau sebut “isi penuh, RM60”. Kalau odometer ditinggalkan, Kete meneka dan menandakannya sebagai tekaan.',
      ],
      [
        'Boleh baharui roadtax?',
        'Tidak. Ia beritahu anda dua bulan lebih awal bahawa roadtax sudah boleh dibaharui, dan sekali lagi sebelum tamat. Pembaharuan dibuat dengan JPJ atau ejen yang sah.',
      ],
      [
        'Adakah angka BUDI95 itu rasmi?',
        'Tidak. Ia anggaran daripada isian yang anda log. Baki rasmi ada di <a>portal BUDI Madani</a>.',
      ],
    ],
  },

  end: {
    heading: 'Akan datang ke iPhone dan Android.',
    body: 'Belum ada di gedung aplikasi. Pautannya akan ada di sini nanti.',
    top: 'Cuba kenderaan lain',
  },
  foot: {
    independent:
      'Kete ialah aplikasi bebas. Ia tidak bergabung dengan atau disahkan oleh JPJ, Kementerian Kewangan atau mana-mana agensi kerajaan.',
    sources:
      'Kenderaan mengikut pendaftaran JPJ di data.gov.my. Peta © penyumbang OpenStreetMap. Laman ini tidak menggunakan kuki.',
    privacy: 'Privasi',
    terms: 'Terma',
    help: 'Bantuan',
  },
  months: ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'],
}
