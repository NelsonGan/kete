import type { LocaleModule } from './types';

const zh: LocaleModule = {
  meta: { code: 'zh', flag: '🇨🇳', label: '简体中文' },
  phone: {
    dash: { h: 'BUDI95\n估计剩余公升' },
    cover: { h: '路税和保险\n倒数' },
    fuel: { h: '在油站\n记录打油' },
    ev: { h: '电动车\n充电费用' },
    moto: { h: '摩托车\n也能用' },
    care: { h: '接下来的\n保养和零件' },
    month: { h: '每个月的\n费用' },
    panel: {
      title: 'Kete\n帮您记录',
      fuel: { t: '打油', b: '公升、价钱和每公升公里数' },
      charge: { t: '电动车充电', b: '在家或在外，以及每公里费用' },
      care: { t: '保养', b: '做过什么，接下来做什么' },
      cover: { t: '路税和保险', b: '到期之前提醒您' },
      other: { t: '过路费、停车和洗车', b: '都算进每月费用' },
    },
  },
  search: { headline: '拍下油泵，\n记录打油', camera: '油泵、里程表或收据', scanning: '正在读取油泵' },
  feature: { title: '打油、保养\n和路税' },
  landing: { title: '汽车和摩托车的记录本', subtitle: '打油、充电、保养、路税和保险。适用于马来西亚。' },
};

export default zh;
