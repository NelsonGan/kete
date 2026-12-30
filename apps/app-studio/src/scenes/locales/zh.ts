import type { LocaleModule } from './types';

const zh: LocaleModule = {
  meta: { code: 'zh', flag: '🇨🇳', label: '简体中文' },
  phone: {
    home: { h: '记录您的\n油耗' },
    logbook: { h: '每次打油的\nkm/L' },
    cover: { h: '路税和保险\n倒数' },
    fuel: { h: '在油站\n记录打油' },
    ev: { h: '电动车\n充电费用' },
    moto: { h: '摩托车\n也能用' },
    care: { h: '记录保养\n和零件' },
    month: { h: '每个月的\n费用' },
    panel: {
      title: 'Kete\n帮您记录',
      fuel: { t: '油耗', b: '每次打满后的每公升公里数' },
      charge: { t: '电动车充电', b: '在家或在外，以及每公里费用' },
      care: { t: '保养', b: '做过什么，接下来做什么' },
      cover: { t: '路税和保险', b: '到期之前提醒您' },
      other: { t: '过路费、停车和洗车', b: '都算进每月费用' },
    },
  },
  feature: { title: '打油、保养\n和路税' },
  landing: { title: '汽车和摩托车的记录本', subtitle: '打油、充电、保养、路税和保险。适用于马来西亚。' },
};

export default zh;
