import type { Copy } from './en.ts'

/** Halaman yang sama dalam Bahasa Malaysia. */
export const ms: Copy = {
  title: 'Aplikasi Kete: kos minyak, cas EV, servis dan roadtax',
  description:
    'Log minyak, cas EV, km/L sebenar, servis, roadtax, tol dan liter BUDI95 untuk kereta atau motor anda di Malaysia. Akan datang ke iPhone dan Android.',
  skip: 'Terus ke halaman',
  languages: 'Bahasa',
  heading: 'Lihat kos kenderaan anda sebulan',
  lede: 'Kete ialah aplikasi untuk log minyak, cas, servis, cukai jalan, cucian dan tol. Boleh digunakan untuk kereta, motor dan EV di Malaysia.',
  soon: 'Akan datang ke iPhone dan Android',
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
    goes: '{name} sepatutnya mencapai lebih kurang <b>{value} {unit}</b>, pada <b>{rate}</b> {measure}.',
    goesEv:
      '{name} sepatutnya mencapai lebih kurang <b>{value} {unit}</b>, pada <b>{rate}</b> {measure}.',
    litre: 'seliter',
    kwh: 'setiap kWh',
    past: 'Lebih kurang <b>{litres} L</b> daripadanya melebihi had BUDI95 {quota} L, pada {rate}.',
  },
  rig: {
    which: 'Kenderaan',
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

  receipt: {
    heading: 'Jumlah kos sebulan',
    body: 'Bahan api, alat ganti dan cukai jalan di sini dikira daripada harga yang diterbitkan. Insurans, tol, parkir dan cucian dibiarkan kosong. Log semuanya dalam Kete untuk melihat jumlah sebulan dan kos setiap kilometer.',
    driven: '{km} km sebulan',
    diesel: 'Diesel',
    fuel: '{grade}, {units} L',
    charge: '{units} kWh',
    at: 'Pada {rate}',
    atKwh: 'Pada {rate}',
    past: 'Melebihi had BUDI95, {units} L',
    care: 'Tayar, minyak hitam, alat ganti',
    careEv: 'Tayar dan alat ganti',
    careDetail: 'Purata mengikut jangka hayat',
    tax: 'Cukai jalan',
    taxDetail: '{amount} setahun, {region}',
    insurance: 'Insurans',
    toll: 'Tol dan parkir',
    wash: 'Cucian',
    yours: 'Dibiarkan kosong',
    total: 'Setakat ini',
    each: 'Kos memandu',
    senKm: '{sen} sen sekilometer',
    estimate: 'Anggaran, daripada kadar yang diterbitkan.',
    regions: { peninsular: 'Semenanjung', sabah: 'Sabah', sarawak: 'Sarawak' },
  },

  say: 'Kete kira <i>gauge-fill</i> <b>km/L sebenar</b> anda dari satu tangki penuh ke tangki penuh berikutnya, serta anggaran baki <i>gas-pump-fill</i> <b>BUDI95</b>. Ia ingatkan anda apabila tiba masa <i>wrench-fill</i> <b>servis</b>, <i>shield-check-fill</i> <b>cukai jalan dan insurans</b>. Ia simpan <i>letter-circle-p-fill</i> <b>tol dan parkir</b>, <i>drop-fill</i> <b>cucian</b> dan <i>charging-station-fill</i> <b>cas</b> dalam satu log, bersama foto <i>file-text-fill</i> <b>dokumen</b> anda. Ia sediakan PDF <i>briefcase-fill</i> <b>tuntutan kerja</b>, dan kira minyak serta tol untuk <i>road-horizon-fill</i> <b>balik kampung</b>.',

  shots: {
    heading: 'Skrin aplikasi',
    body: 'Kenderaan dan jumlah di dalamnya ialah contoh.',
    from: 'ms',
    list: [
      ['dash', 'Utama', 'Anggaran baki BUDI95, dan apa yang perlu dibuat'],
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
        'Log secara manual, peringatan dan semua kalkulator adalah percuma. Kete Pro ialah langganan untuk lebih banyak bacaan foto, lebih banyak kenderaan, berkongsi garaj dan eksport.',
      ],
      [
        'Kenderaan apa yang ada?',
        'Kereta, motosikal dan EV yang didaftarkan di Malaysia. Model yang tiada dalam senarai boleh ditaip sendiri.',
      ],
      [
        'Boleh baca resit?',
        'Boleh. Ambil foto pam, odometer atau resit, kemudian semak bacaannya. Anda juga boleh sebut “isi penuh, RM60”. Jika odometer tidak diisi, Kete membuat anggaran dan menandakannya sebagai anggaran.',
      ],
      [
        'Boleh baharui roadtax?',
        'Tidak. Ia ingatkan anda dua bulan sebelum tarikh tamat, iaitu apabila roadtax sudah boleh dibaharui, dan sekali lagi sebelum tamat. Pembaharuan dibuat dengan JPJ atau ejen yang sah.',
      ],
      [
        'Adakah angka BUDI95 itu rasmi?',
        'Tidak. Ia anggaran daripada isian yang anda log. Baki rasmi ada di <a>portal BUDI Madani</a>.',
      ],
    ],
  },

  end: {
    heading: 'Akan datang ke iPhone dan Android',
    body: 'Belum ada di App Store dan Google Play. Pautannya akan ada di halaman ini.',
    top: 'Tukar kenderaan',
  },
  foot: {
    independent:
      'Kete ialah aplikasi bebas. Ia tidak bergabung dengan atau disahkan oleh JPJ, Kementerian Kewangan atau mana-mana agensi kerajaan.',
    sources:
      'Senarai kenderaan daripada pendaftaran JPJ di data.gov.my. Peta © penyumbang OpenStreetMap. Laman ini tidak menggunakan kuki.',
    privacy: 'Privasi',
    terms: 'Terma',
    help: 'Bantuan',
  },
}
