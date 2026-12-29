import type { Copy } from './en.ts'

/** 简体中文版。用词跟着马来西亚人的说法，也和应用里的一样：打油、路税、过路费、仙。 */
export const zh: Copy = {
  title: 'Kete 应用：打油、充电、保养和路税的费用',
  description:
    '记录汽车或摩托车的打油、充电、真正的 km/L、保养、路税、过路费和 BUDI95 公升数。马来西亚适用，即将登陆 iPhone 和 Android。',
  skip: '跳到内容',
  languages: '语言',
  heading: '查看每月养车费用',
  lede: '适用于马来西亚的汽车、摩托车和电动车。',
  soon: '即将登陆 iPhone 和 Android',
  storeBadge: '即将推出',
  storeLines: ['下载请到', '下载请到'],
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
    goes: '{name} 预计可跑 <b>{value} {unit}</b>，{measure} <b>{rate}</b>。',
    /** For a model the maker gives no figure for. */
    typical: {
      car: '按一般汽车 <b>{value} {unit}</b>、{measure} <b>{rate}</b> 计算。',
      motorcycle: '按一般摩托车 <b>{value} {unit}</b>、{measure} <b>{rate}</b> 计算。',
    },
    litre: '每公升',
    kwh: '每 kWh',
    past: '其中约 <b>{litres} L</b> 超出 BUDI 每月 {quota} L 的配额，以每公升 {rate} 计算。',
  },
  rig: {
    which: '车辆',
    year: '年份',
    engine: '引擎',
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

  picker: {
    field: '品牌和车款',
    title: '选择车辆',
    search: '搜索',
    placeholder: 'Myvi, Vios, Y15ZR',
    car: '汽车',
    motorcycle: '摩托车',
    all: '所有品牌',
    count: '{count} 款',
    none: '找不到',
    close: '关闭',
    failed: '列表加载失败，请再试一次。',
  },

  receipt: {
    heading: '一个月的费用',
    body: '空白的费用可以在 Kete 里记录。',
    driven: '每月 {km} km',
    diesel: '柴油',
    fuel: '{grade}，{units} L',
    charge: '{units} kWh',
    at: '每公升 {rate}',
    atKwh: '每 kWh {rate}',
    past: '超出 BUDI 配额，{units} L',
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

  logs: {
    heading: '可以记录什么',
    body: 'Kete 会算出 km/L、每公里费用和 BUDI95 大约剩多少。',
    tiles: {
      fuel: '打油',
      charge: '充电',
      care: '保养',
      cover: '路税和保险',
      toll: '过路费和停车',
      wash: '洗车',
      papers: '证件',
      work: '公务报销',
    },
  },

  shots: {
    heading: '应用画面',
    body: '车辆和金额只是例子。',
    list: [
      ['dash', '首页', 'BUDI95 预计余额和到期事项'],
      ['logbook', '记录', '打油、过路费和洗车，新的在前'],
      ['care', '保养', '哪些部分该保养了'],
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
        '记录、提醒和计算器免费。Kete Pro 是订阅，可以读取更多照片、添加更多车辆、共用车库和导出。',
      ],
      ['可以读取收据吗？', '可以，拍下收据、油泵或里程表就行。'],
      ['可以更新路税吗？', '不可以，只会提醒。更新要通过陆路交通局 (JPJ) 或授权代理。'],
      ['BUDI95 的数字是官方的吗？', '不是，是估计的。官方余额在 <a>BUDI Madani 网站</a>。'],
    ],
  },

  contact: {
    heading: '报告问题或提功能建议',
    body: '请到我们的 Discord 服务器，它和我们的另外两个应用 Money2Time、RiceCal 共用。',
    discord: '打开 Discord',
    email: '账号或付款的问题，请写信到 <a>support@kete.my</a>。',
  },

  end: {
    heading: 'Kete iPhone 和 Android 版',
    top: '换一辆车',
  },
  foot: {
    independent:
      'Kete 是独立应用，与陆路交通局 (JPJ)、财政部或任何政府机构无关，也没有获得它们认可。',
    sources:
      '车款资料来自 data.gov.my 的 JPJ 注册数据。地图 © OpenStreetMap 贡献者。本网站不使用 cookie。您选择的车辆和输入的车牌只保存在此浏览器中。',
    privacy: '隐私政策',
    terms: '使用条款',
    help: '帮助',
  },
}
