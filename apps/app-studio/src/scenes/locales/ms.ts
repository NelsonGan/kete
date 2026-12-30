import type { LocaleModule } from './types';

const ms: LocaleModule = {
  meta: { code: 'ms', flag: '🇲🇾', label: 'Bahasa Melayu' },
  phone: {
    dash: { h: 'Anggaran baki\nliter BUDI95' },
    cover: { h: 'Kiraan hari roadtax\ndan insurans' },
    fuel: { h: 'Rekod isian minyak\ndi pam' },
    ev: { h: 'Kos cas\nuntuk EV anda' },
    moto: { h: 'Untuk motosikal\nanda juga' },
    care: { h: 'Servis dan alat ganti\nseterusnya' },
    month: { h: 'Kos\nsetiap bulan' },
    panel: {
      title: 'Apa yang Kete\nsimpan',
      fuel: { t: 'Minyak', b: 'Liter, harga dan km seliter' },
      charge: { t: 'Cas EV', b: 'Di rumah atau di luar, dan kos sekilometer' },
      care: { t: 'Servis', b: 'Apa yang sudah dibuat dan yang seterusnya' },
      cover: { t: 'Roadtax dan insurans', b: 'Peringatan sebelum tamat' },
      other: { t: 'Tol, parkir dan cucian', b: 'Semua dalam kos bulanan' },
    },
  },
  search: { headline: 'Ambil gambar pam,\nrekod minyak', camera: 'PAM, ODOMETER ATAU RESIT', scanning: 'Membaca pam' },
  feature: { title: 'Minyak, servis\ndan roadtax' },
  landing: { title: 'Buku log kereta dan motor anda', subtitle: 'Minyak, cas EV, servis, roadtax dan insurans. Dibuat untuk Malaysia.' },
};

export default ms;
