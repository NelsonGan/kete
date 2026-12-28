import type { Copy } from './en.ts'

/** 简体中文版。用词跟着马来西亚人的说法，也和应用里的一样：打油、路税、过路费、仙。 */
export const zh: Copy = {
  title: 'Kete 应用：打油、充电、保养和路税的费用',
  description:
    '记录汽车或摩托车的打油、充电、真正的 km/L、保养、路税、过路费和 BUDI95 公升数。马来西亚适用，即将登陆 iPhone 和 Android。',
  skip: '跳到内容',
  languages: '语言',
  heading: '查看每月养车费用',
  lede: 'Kete 是一个养车记录应用，可以记录打油、充电、保养、路税、洗车和过路费，适用于马来西亚的汽车、摩托车和电动车。',
  soon: '即将登陆 iPhone 和 Android',
  date: '{month}{day}日',
  months: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  sen: '仙',

  dial: {
    fuel: '每月<b>汽油</b>，约',
    diesel: '每月<b>柴油</b>，约',
    charge: '每月<b>充电</b>，约',
    plate: '车牌',
    plateHint: '输入您的车牌',
    turn: '拖动即可转动',
    km: '每月公里数',
    spoken: '{km} km，每月 {amount}',
    goes: '{name} 的油耗应该约 <b>{value} {unit}</b>，{measure} <b>{rate}</b>。',
    goesEv: '{name} 的电耗应该约 <b>{value} {unit}</b>，{measure} <b>{rate}</b>。',
    litre: '每公升',
    kwh: '每 kWh',
    past: '其中约 <b>{litres} L</b> 超出 BUDI95 每月 {quota} L 的配额，以每公升 {rate} 计算。',
  },
  rig: {
    which: '车辆',
    paint: '车身颜色',
    any: '任何颜色',
    paints: {
      white: '白色',
      silver: '银色',
      graphite: '深灰色',
      black: '黑色',
      red: '红色',
      blue: '蓝色',
      orange: '橙色',
      yellow: '黄色',
      green: '绿色',
      brown: '褐色',
    },
    pump: '油价',
    plug: '充电地点',
    supplies: {
      budi: '用 BUDI',
      market: '市场价',
      home: '家里',
      ac: '商场、公司',
      dc: '快充站',
    },
  },

  receipt: {
    heading: '一个月的费用',
    body: '油费或电费、零件和路税是按公开的价钱算的。保险、过路费、停车费和洗车费留空。记在 Kete 里，就会算出整个月的总数和每公里的费用。',
    driven: '每月 {km} km',
    diesel: '柴油',
    fuel: '{grade}，{units} L',
    charge: '{units} kWh',
    at: '每公升 {rate}',
    atKwh: '每 kWh {rate}',
    past: '超出 BUDI95 配额，{units} L',
    care: '轮胎、引擎油和零件',
    careEv: '轮胎和零件',
    careDetail: '按使用寿命分摊',
    tax: '路税',
    taxDetail: '每年 {amount}，{region}',
    insurance: '保险',
    toll: '过路费和停车',
    wash: '洗车',
    yours: '留空',
    total: '小计',
    each: '行车成本',
    senKm: '{sen} 仙/公里',
    estimate: '按公开的价钱估计。',
    regions: { peninsular: '西马', sabah: '沙巴', sarawak: '砂拉越' },
  },

  say: 'Kete 会按两次打满油之间的里程，算出您<i>gauge-fill</i> <b>真正的 km/L</b>，也会估计 <i>gas-pump-fill</i> <b>BUDI95</b> 还剩多少。<i>wrench-fill</i> <b>保养</b>、<i>shield-check-fill</i> <b>路税和保险</b>到期时会提醒您。<i>letter-circle-p-fill</i> <b>过路费和停车</b>、<i>drop-fill</i> <b>洗车</b>和<i>charging-station-fill</i> <b>充电</b>都在同一份记录里，<i>file-text-fill</i> <b>证件</b>可以拍照保存。<i>briefcase-fill</i> <b>公务报销</b>可以做成 PDF，<i>road-horizon-fill</i> <b>回乡</b>的油钱和过路费也可以先算好。',

  shots: {
    heading: '应用画面',
    body: '以下是英文版画面，车辆和金额只是例子。',
    // Until the app's Chinese screens are taken.
    from: 'en',
    list: [
      ['dash', '首页', 'BUDI95 估计剩余，以及到期事项'],
      ['logbook', '记录', '打油、过路费和洗车，新的在前'],
      ['care', '保养', '哪些部分到期了'],
      ['charge', '充电', '金额、kWh 和电量'],
      ['claims', '公务报销', '一个月的里程和过路费'],
      ['papers', '证件夹', '路税、驾照和保险'],
    ],
  },

  pump: {
    heading: '油价',
    from: '每公升 RM，{date}起',
    budi95: 'RON95，用 BUDI',
    ron97: 'RON97',
    diesel: '柴油，用 BUDI',
    market: '市场价 {price}',
    noBudi: '市场价',
    source: '油价来自财政部，取自 <a>data.gov.my</a>。',
  },

  answers: {
    heading: '常见问题',
    list: [
      [
        '要付费吗？',
        '手动记录、提醒和所有计算器都免费。Kete Pro 是订阅，可以读取更多照片、添加更多车辆、共用车库和导出记录。',
      ],
      ['有哪些车款？', '在马来西亚注册的汽车、摩托车和电动车。找不到的车款可以自己输入。'],
      [
        '可以读取收据吗？',
        '可以。拍下油泵、里程表或收据，再检查读到的数字。也可以说“打满油，60 块”。里程表没填的话，Kete 会估计，并标明是估计。',
      ],
      [
        '可以更新路税吗？',
        '不可以。到期前两个月可以更新时会提醒您，快到期时再提醒一次。更新要通过陆路交通局 (JPJ) 或授权代理。',
      ],
      [
        'BUDI95 的数字是官方的吗？',
        '不是。这是按您记录的打油估计的。官方余额在 <a>BUDI Madani 网站</a>。',
      ],
    ],
  },

  end: {
    heading: '即将登陆 iPhone 和 Android',
    body: '目前还没有上架。上架后，下载链接会在这一页。',
    top: '换一辆车',
  },
  foot: {
    independent:
      'Kete 是独立应用，与陆路交通局 (JPJ)、财政部或任何政府机构无关，也没有获得它们认可。',
    sources:
      '车款资料来自 data.gov.my 的 JPJ 注册数据。地图 © OpenStreetMap 贡献者。本网站不使用 cookie。',
    privacy: '隐私政策',
    terms: '使用条款',
    help: '帮助',
  },
}
