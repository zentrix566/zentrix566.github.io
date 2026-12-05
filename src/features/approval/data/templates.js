// 审批模拟器的静态语料：岗位模板、随机公文标题、等待原因与兜底批复。
// 页面层负责流程编排，这里只提供数据与纯函数。

// 岗位模板：ranks 从基层到顶层排列，按「审批环节数」从第一个开始截取。
// doc 为办结单样式：style 决定红头/企业/高校三种版式，org/sub 是版头文字，sealTop/sealBottom 是印章文字。
export const TEMPLATES = [
  {
    key: 'company',
    name: '企业公司',
    emoji: '🏢',
    desc: '主管 → 经理 → 总监 → …… → 董事长',
    doc: { style: 'company', org: '××公司', sub: '内部审批流转单', sealTop: '××公司', sealBottom: '审批专用章' },
    ranks: [
      '部门主管', '部门经理', '高级经理', '总监', '高级总监', '副总经理',
      '常务副总经理', '总经理', '副总裁', '总裁', '副董事长', '董事长'
    ]
  },
  {
    key: 'government',
    name: '政府机关',
    emoji: '🏛️',
    desc: '科员 → 科长 → 处长 → …… → 部长',
    doc: { style: 'gov', org: '××机关文件', sub: '', sealTop: '××机关', sealBottom: '审批专用' },
    ranks: [
      '科员', '副科长', '科长', '副处长', '处长', '一级调研员',
      '副局长', '局长', '副厅长', '厅长', '副部长', '部长'
    ]
  },
  {
    key: 'university',
    name: '高校事业单位',
    emoji: '🎓',
    desc: '辅导员 → 系主任 → 院长 → …… → 校长',
    doc: { style: 'edu', org: '××大学', sub: '文 件 审 批 单', sealTop: '××大学', sealBottom: '审批专用' },
    ranks: [
      '辅导员', '教研室副主任', '教研室主任', '系副主任', '系主任', '副院长',
      '院长', '校长助理', '副校长', '常务副校长', '校长', '党委书记'
    ]
  }
]

// 随机公文标题池：尽量通用，三种模板都适用
export const RANDOM_TITLES = [
  '关于申请更换办公区老化鼠标垫的请示',
  '关于为员工食堂增设麻辣烫窗口的请示',
  '关于采购人体工学座椅的经费请示',
  '关于将午休时间延长至 90 分钟的请示',
  '关于申请年度团建经费的报告',
  '关于维修办公楼电梯错层按钮的紧急报告',
  '关于申请开通外网访问权限的请示',
  '关于更换会议室投影仪灯泡的请示',
  '关于调整中央空调温度设定范围的请示',
  '关于申请增配打印机硒鼓的请示',
  '关于为值班岗位发放加餐补贴的请示',
  '关于改造卫生间烘手器的立项报告',
  '关于申请购买绿植美化办公环境的请示',
  '关于统一更换工位插线板的请示',
  '关于举办趣味运动会经费的请示',
  '关于茶叶消耗超标情况的说明报告',
  '关于申请增设停车位充电桩的报告',
  '关于推行打印纸双面使用的情况说明'
]

// 长时间等待（≥24 小时）时随机附加的原因
export const SLOW_REASONS = [
  '在外地出差', '带队外出调研', '连轴开会中', '出国考察', '病假休养中',
  '文件积压待批', '参加封闭培训', '正在休假', '秘书排队排版', '批件在传阅路上'
]

// AI 不可用时的本地兜底批复
export const FALLBACK_COMMENTS = [
  '同意，请按规办理。',
  '原则同意，转下一环节。',
  '拟同意，请完善附件后继续。',
  '先放一放，再研究研究。',
  '情况已知悉，按程序推进。',
  '同意办理，注意控制经费。',
  '建议再补充一份说明材料。',
  '同意，抄送相关部门会签。',
  '基本可行，请依法依规推进。',
  '已阅，请继续按程序报批。'
]

// 被打回时的本地兜底退回意见
export const FALLBACK_REJECTS = [
  '退回：附件依据不足，请补充后重新报送。',
  '退回修改：表述不规范，请按公文格式重报。',
  '退回：需附经费明细，补齐后再报。',
  '退回：建议先会签相关部门再报。',
  '退回：情况说明不充分，退回完善。'
]

const SURNAMES = ['王', '李', '张', '刘', '陈', '杨', '赵', '黄', '周', '吴', '徐', '孙', '马', '朱', '胡', '郭', '何', '林', '罗', '郑']
const GIVEN_NAMES = ['建国', '卫东', '志强', '德华', '文彬', '俊杰', '丽萍', '桂芳', '国庆', '建军', '小明', '海燕', '秀兰', '国栋', '永强', '玉兰', '振华', '书豪', '淑芬', '长贵', '铁柱', '翠花', '有田', '爱民', '凯', '琳', '阳', '帆', '磊', '莹']

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)]
}

// 生成 count 个互不重复的随机姓名
export function makeNames(count) {
  const used = new Set()
  const names = []
  while (names.length < count) {
    const name = pick(SURNAMES) + pick(GIVEN_NAMES)
    if (!used.has(name)) {
      used.add(name)
      names.push(name)
    }
  }
  return names
}

// 随机一个环节的等待时长（小时）：多数几小时内，少数隔天，极少数拖一周
export function randomDurationHours() {
  const r = Math.random()
  if (r < 0.15) return Math.round(15 + Math.random() * 40) / 60 // 15–55 分钟
  if (r < 0.6) return Math.round(1 + Math.random() * 7) // 1–8 小时
  if (r < 0.85) return Math.round(8 + Math.random() * 16) // 8–24 小时
  if (r < 0.97) return Math.round(24 + Math.random() * 48) // 1–3 天
  return Math.round(72 + Math.random() * 96) // 3–7 天
}

// 长等待（≥24 小时）配一个理由，短等待不配
export function reasonFor(hours) {
  return hours >= 24 ? pick(SLOW_REASONS) : ''
}

// 被打回后补正材料的耗时（小时）
export function randomFixHours() {
  return Math.round(1 + Math.random() * 7)
}

// 把小时数格式化成「X 分钟 / X 小时 / X 天 Y 小时」
export function formatDuration(hours) {
  if (hours < 1) return `${Math.round(hours * 60)} 分钟`
  if (hours < 24) {
    const h = Math.floor(hours)
    const m = Math.round((hours - h) * 60)
    return m ? `${h} 小时 ${m} 分钟` : `${h} 小时`
  }
  const d = Math.floor(hours / 24)
  const h = Math.round(hours % 24)
  return h ? `${d} 天 ${h} 小时` : `${d} 天`
}
