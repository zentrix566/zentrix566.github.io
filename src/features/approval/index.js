export default {
  slug: 'approval',
  title: 'AI 公文审批模拟器',
  emoji: '📨',
  description: '一纸请示层层上会：随机岗位梯队与等待时长，AI 逐级批复，看公文多久能走完全流程。',
  order: 4,
  routes: [
    {
      path: '/approval',
      name: 'approval',
      loader: () => import('./pages/ApprovalFlow.vue'),
      meta: { title: 'AI 公文审批模拟器' }
    }
  ]
}
