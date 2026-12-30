import type { LocaleModule } from './types';

const ms: LocaleModule = {
  meta: { code: 'ms', flag: '🇲🇾', label: 'Bahasa Melayu' },
  phone: {
    home: { h: 'Pantau penggunaan\nminyak anda' },
    logbook: { h: 'Lihat km/L anda\nsetiap kali isi' },
    cover: { h: 'Baki hari roadtax\ndan insurans' },
    fuel: { h: 'Rekod isi minyak\ndi pam' },
    ev: { h: 'Kos cas\nuntuk EV anda' },
    moto: { h: 'Untuk motosikal\nanda juga' },
    care: { h: 'Pantau servis\ndan alat ganti' },
    month: { h: 'Kos\nsetiap bulan' },
    panel: {
      title: 'Apa yang Kete\nsimpan',
      fuel: { t: 'Penggunaan minyak', b: 'Km seliter bagi setiap tangki penuh' },
      charge: { t: 'Cas EV', b: 'Di rumah atau di luar, dan kos sekilometer' },
      care: { t: 'Servis', b: 'Apa yang sudah dibuat dan yang seterusnya' },
      cover: { t: 'Roadtax dan insurans', b: 'Peringatan sebelum tamat' },
      other: { t: 'Tol, parkir dan cuci kereta', b: 'Semua dalam kos bulanan' },
    },
  },
  feature: { title: 'Minyak, servis\ndan roadtax' },
  landing: { title: 'Buku log kereta dan motor anda', subtitle: 'Minyak, cas EV, servis, roadtax dan insurans. Dibuat untuk Malaysia.' },
};

export default ms;
