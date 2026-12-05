// 减脂计算器：基础消耗 → 真实热量缺口 → 单次跑步掉秤拆解 → 目标倒推
export default {
  slug: 'fat-loss',
  title: '减脂计算器',
  emoji: '🔥',
  description: '算基础消耗与两个月体重的真实热量缺口，拆解单次跑步掉秤里的水和脂肪，倒推目标减重需要的每日缺口与月跑量。',
  order: 5,
  routes: [
    {
      path: '/fatloss',
      name: 'fatloss',
      loader: () => import('./pages/FatLossCalc.vue'),
      meta: { title: '减脂计算器' }
    }
  ]
}
