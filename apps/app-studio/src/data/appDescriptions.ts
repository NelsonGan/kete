/**
 * Store descriptions and release notes, a language each. English is the source.
 *
 * No price: the store prints it on the same page. Every government figure keeps its
 * source link, and the line that says Kete is not a government app stays near the top.
 * `IOS_EXTRA_LINES` go under the terms link on the App Store only, because Kete uses
 * Apple's standard licence there.
 */
export interface LocaleDescription {
  description: string;
  whatsNew?: string;
}

export const APP_DESCRIPTIONS: Record<string, LocaleDescription> = {
  en: {
    description: `Kete is a logbook for your car or motorcycle: petrol, EV charging, service, roadtax, insurance, washes and tolls.
See your cost per kilometre and what is due next.
Made for Malaysia, in English, Malay and Chinese.
Kete is an independent app, not a government app.

COST PER KILOMETRE
Log a fill or a charge and see your fuel use, your monthly spending and your cost per kilometre.

BUDI95 QUOTA
See roughly how many litres you have left this month, based on the fills you log.

ROADTAX AND INSURANCE
Get a reminder before your roadtax and insurance run out.

SERVICE
Keep service records and receipts, and see which parts are due next.

PETROL, EV AND MOTORCYCLE
Keep more than one vehicle, and share them with your family. In English, Malay and Chinese.

KETE PRO
Logging by hand, reminders and calculators are free. Kete Pro adds up to 1,000 photo readings a month, more vehicles, wheels, paint and extras for how yours looks, sharing, more home screen widgets and exports. It is a monthly or yearly subscription, or one payment. A subscription renews until you cancel it in your store account, at least 24 hours before the period ends.
Terms of use: https://kete.my/terms
Privacy policy: https://kete.my/privacy

NOT A GOVERNMENT APP
Kete is an independent app. It does not represent, and is not affiliated with or endorsed by, JPJ, the Ministry of Finance or any government agency. Quota and roadtax figures are estimates. Official sources:
Fuel prices: https://data.gov.my/data-catalogue/fuelprice
BUDI95: https://www.budimadani.gov.my
Roadtax: https://www.jpj.gov.my
Weather: https://www.met.gov.my`,
    whatsNew: `- Log petrol and EV charging
- Reminders for roadtax and insurance
- See what needs servicing next

This is the first version of Kete.`,
  },
  ms: {
    description: `Kete ialah buku log kereta dan motor anda: minyak, cas EV, servis, roadtax, insurans, cuci dan tol.
Lihat kos sekilometer dan apa yang perlu dibuat seterusnya.
Dibuat untuk Malaysia, dalam bahasa Melayu, Inggeris dan Cina.
Kete ialah aplikasi bebas, bukan aplikasi kerajaan.

KOS SEKILOMETER
Rekod setiap kali isi minyak atau cas EV, dan lihat penggunaan, belanja bulanan serta kos setiap kilometer.

KUOTA BUDI95
Lihat anggaran baki liter bulan ini berdasarkan log isi minyak anda.

ROADTAX DAN INSURANS
Terima peringatan sebelum roadtax dan insurans tamat.

SERVIS
Simpan rekod servis dan resit, dan lihat servis dan alat ganti seterusnya.

PETROL, EV DAN MOTOSIKAL
Simpan lebih daripada satu kenderaan, dan kongsi dengan keluarga. Dalam bahasa Inggeris, Melayu dan Cina.

KETE PRO
Log secara manual, peringatan dan kalkulator adalah percuma. Kete Pro menambah sehingga 1,000 bacaan foto sebulan, lebih banyak kenderaan, rim, cat dan aksesori untuk rupa kenderaan anda, perkongsian, lebih banyak widget skrin utama dan eksport. Pilih langganan bulanan atau tahunan, atau bayar sekali sahaja. Langganan dibaharui sehingga anda batalkan dalam akaun kedai aplikasi, sekurang-kurangnya 24 jam sebelum tempoh tamat.
Terma penggunaan: https://kete.my/terms
Dasar privasi: https://kete.my/privacy

BUKAN APLIKASI KERAJAAN
Kete ialah aplikasi bebas. Ia tidak mewakili, tiada kaitan dengan dan tidak disokong oleh JPJ, Kementerian Kewangan atau mana-mana agensi kerajaan. Angka kuota dan roadtax ialah anggaran. Sumber rasmi:
Harga minyak: https://data.gov.my/data-catalogue/fuelprice
BUDI95: https://www.budimadani.gov.my
Roadtax: https://www.jpj.gov.my
Cuaca: https://www.met.gov.my`,
    whatsNew: `- Rekod minyak dan cas EV
- Peringatan roadtax dan insurans
- Lihat apa yang perlu diservis

Ini versi pertama Kete.`,
  },
  zh: {
    description: `Kete 是汽车和摩托车的记录本：打油、电动车充电、保养、路税、保险、洗车和过路费。
查看每公里费用，以及接下来要处理的事。
适用于马来西亚，有中文、英文和马来文。
Kete 是独立应用，不是政府应用。

每公里费用
记录每次打油或充电，查看油耗、每月花费和每公里费用。

BUDI95 配额
根据您的打油记录，估计这个月还剩多少公升。

路税和保险
到期之前会提醒您。

保养
保存保养记录和收据，查看接下来该做什么。

汽油车、电动车和摩托车
可以放多辆车，也可以和家人共用。有中文、英文和马来文。

Kete Pro
自己记录、提醒和计算器免费。Kete Pro 每月最多可读取 1,000 张照片，也可以添加更多车辆、改装车辆外观、共用车库、使用更多主屏幕小组件和导出。可以按月或按年订阅，或一次付清。订阅会自动续费。如要取消，请最迟在到期前 24 小时到商店账号里取消。
使用条款：https://kete.my/terms
隐私政策：https://kete.my/privacy

不是政府应用
Kete 是独立应用，不代表陆路交通局 (JPJ)、财政部或任何政府机构，与它们无关，也没有获得它们认可。配额和路税数字是估计。官方来源：
油价：https://data.gov.my/data-catalogue/fuelprice
BUDI95：https://www.budimadani.gov.my
路税：https://www.jpj.gov.my
天气：https://www.met.gov.my`,
    whatsNew: `- 记录打油和电动车充电
- 路税和保险到期提醒
- 查看接下来要保养什么

这是 Kete 的第一个版本。`,
  },
};

export const IOS_EXTRA_LINES: Record<string, string> = {
  en: 'Apple licence (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/',
  ms: 'Lesen Apple (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/',
  zh: 'Apple 许可协议 (EULA)：https://www.apple.com/legal/internet-services/itunes/dev/stdeula/',
};

/** Display order, and the list every upload goes through. */
export const DESCRIPTION_LOCALE_CODES = ['en', 'ms', 'zh'] as const;
