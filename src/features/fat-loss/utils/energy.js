// 减脂计算器的纯计算函数：基础消耗、热量缺口、跑步掉秤拆解、目标倒推。
// 口径来自《减脂计划》《跑步记录》笔记：所有热量均为估算，误差 ±10–15%，只看方向和差距。

// 1 斤身体脂肪 ≈ 3850 kcal（1 kg ≈ 7700；肥肉含水，不是纯油的 9000）
export const KCAL_PER_JIN = 3850
// 每公里跑步净消耗 ≈ 1.02 × 体重 kg（83 kg ≈ 85 kcal）
export const KCAL_PER_KM_PER_KG = 1.02
// 每公里散步净消耗 ≈ 0.93 × 体重 kg（83 kg ≈ 77 kcal，笔记口径 75–80）
export const WALK_KCAL_PER_KM_PER_KG = 0.93
// 散步典型配速 13.5 分/km（笔记口径 12–15 分/km），距离按时长折算用
export const WALK_PACE_MIN_PER_KM = 13.5
// 每爬升 1 m ≈ 0.75 kcal（100 m ≈ 75）
export const KCAL_PER_M_CLIMB = 0.75
export const FAT_KCAL_PER_G = 9
export const GLYCOGEN_KCAL_PER_G = 4
// 1 g 糖原绑定约 3 g 水，烧糖原时一起离开身体
export const WATER_PER_GLYCOGEN = 3
// 不填身高/出生年时的自然消耗粗估：26 kcal/kg（83 kg ≈ 2160，落在日常账 2100–2200 内）
export const ROUGH_TDEE_PER_KG = 26
// 不填用时时的汗水估算按 7 分/km 折算（轻松跑 9 g/min × 7 ≈ 63 g/km，落在 60–110 g/km 区间）
export const DEFAULT_PACE_MIN_PER_KM = 7

// 自然消耗粗估（只知道体重时用）
export function roughNaturalBurn(weightKg) {
  return weightKg * ROUGH_TDEE_PER_KG
}

// BMI = 体重 kg ÷ 身高 m²
export function bmi(weightKg, heightCm) {
  const m = heightCm / 100
  return weightKg / (m * m)
}

// 中国成人 BMI 体重分级（WS/T 428）：偏瘦 <18.5，正常 18.5–<24，超重 24–<28，肥胖 ≥28。
// tone 用于配色：ok 正常 / warn 注意 / bad 需警惕；工具的缺口减重口径只适合超重及以上人群。
export function bmiCategory(bmiValue) {
  if (bmiValue < 18.5) return { key: 'under', label: '偏瘦', tone: 'bad' }
  if (bmiValue < 24) return { key: 'normal', label: '正常', tone: 'ok' }
  if (bmiValue < 28) return { key: 'over', label: '超重', tone: 'warn' }
  return { key: 'obese', label: '肥胖', tone: 'bad' }
}

// 标准体重（常用公式，分性别）：男 =（身高 cm − 80）× 0.7，女 =（身高 cm − 70）× 0.6，±10% 算正常范围。
// BMI 分级线男女通用，但「理想体重该多重」男女不同，这个公式是性别差异的粗略体现。
export function standardWeight(heightCm, gender) {
  return gender === 'female' ? (heightCm - 70) * 0.6 : (heightCm - 80) * 0.7
}

// 活动档位：日常活动消耗 NEAT（不含跑步），办公室档对应日常账实测 2100–2200 kcal
export const ACTIVITY_LEVELS = [
  { key: 'sedentary', label: '久坐（几乎不走动）', neat: 150 },
  { key: 'office', label: '办公室工作（正常上班）', neat: 400 },
  { key: 'active', label: '活跃（常走动/体力活）', neat: 650 }
]

// 运动类型
export const MODES = [
  { key: 'run', label: '跑步' },
  { key: 'walk', label: '散步' }
]

// 强度档位：脂肪供能占比与汗水速率（克/分钟），来自燃脂心率区间表与跑后实测
export const INTENSITIES = [
  { key: 'walk', label: '散步 / 超轻松', fatRatio: 0.65, sweatPerMin: 4, hint: '约 13 分/km，基本不出汗，脂肪占比最高' },
  { key: 'easy', label: '轻松跑（燃脂区间）', fatRatio: 0.55, sweatPerMin: 9, hint: '6:30–7:15/km，脂肪占比高位 + 总消耗更大' },
  { key: 'moderate', label: '中等强度', fatRatio: 0.4, sweatPerMin: 12, hint: '6:00 前后，糖占比反超' },
  { key: 'hard', label: '高强度', fatRatio: 0.3, sweatPerMin: 15, hint: '5:30 以内，练心肺不是燃脂课' }
]

// Mifflin-St Jeor 基础代谢；gender 为 'male' | 'female'
export function bmr({ weightKg, heightCm, age, gender }) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age
  return gender === 'female' ? base - 161 : base + 5
}

// 自然消耗（不含跑步）= BMR + NEAT
export function naturalBurn(params, neat) {
  return bmr(params) + neat
}

// 跑步净消耗 kcal = 1.02 × kg × km + 0.75 × 爬升 m
export function runKcal({ weightKg, distanceKm, climbM = 0 }) {
  return KCAL_PER_KM_PER_KG * weightKg * distanceKm + KCAL_PER_M_CLIMB * (climbM || 0)
}

// 单次运动掉秤拆解（mode: 'run' 跑步 | 'walk' 散步）。
// measuredLossG 为跑/走前后的实测掉秤（克），填了按实测拆汗水；
// minutes 不填时跑步按 7 分/km、散步按 13.5 分/km 的典型配速折算。汗水为余项，可能为负（实测偏轻或强度档位偏低），按 0 处理并标记。
export function activityBreakdown({ weightKg, distanceKm, climbM = 0, minutes = 0, intensityKey = 'easy', mode = 'run', measuredLossG = null }) {
  const intensity = INTENSITIES.find((i) => i.key === intensityKey) ?? INTENSITIES[1]
  const total = (mode === 'walk' ? WALK_KCAL_PER_KM_PER_KG : KCAL_PER_KM_PER_KG) * weightKg * distanceKm + KCAL_PER_M_CLIMB * (climbM || 0)
  const fat = (total * intensity.fatRatio) / FAT_KCAL_PER_G
  const glycogen = (total * (1 - intensity.fatRatio)) / GLYCOGEN_KCAL_PER_G
  const boundWater = glycogen * WATER_PER_GLYCOGEN
  const estimatedSweat = minutes > 0
    ? minutes * intensity.sweatPerMin
    : distanceKm * intensity.sweatPerMin * (mode === 'walk' ? WALK_PACE_MIN_PER_KM : DEFAULT_PACE_MIN_PER_KM)
  const fromMeasured = typeof measuredLossG === 'number' && measuredLossG > 0
  const sweat = fromMeasured ? measuredLossG - fat - glycogen - boundWater : estimatedSweat
  const totalLoss = fat + glycogen + boundWater + Math.max(sweat, 0)
  const pct = (g) => (totalLoss > 0 ? g / totalLoss : 0)
  return {
    totalKcal: total,
    intensity,
    fat,
    glycogen,
    boundWater,
    sweat: Math.max(sweat, 0),
    sweatClamped: fromMeasured && sweat < 0,
    totalLoss,
    fromMeasured,
    usedDefaultPace: !(minutes > 0),
    share: {
      fat: pct(fat),
      glycogen: pct(glycogen),
      boundWater: pct(boundWater),
      sweat: pct(Math.max(sweat, 0))
    }
  }
}

// 体重趋势反推日均盈亏：正 = 盈余（在涨），负 = 缺口（在掉）
export function trendDeficit({ deltaJin, days }) {
  return (deltaJin * KCAL_PER_JIN) / days
}

// 月跑量摊平到每天（30 天口径）
export function runDailyAvg({ monthlyKm, weightKg }) {
  return (monthlyKm * KCAL_PER_KM_PER_KG * weightKg) / 30
}

// 目标倒推：目标月减重 → 需要的日均缺口；再按计划摄入 / 计划跑量分摊到饮食和跑步。
// plannedIntake / plannedMonthlyKm 缺省视为 null（未填）。
export function goalPlan({ targetJinPerMonth, weightKg, dailyNaturalBurn, plannedIntake = null, plannedMonthlyKm = null }) {
  const needDaily = (targetJinPerMonth * KCAL_PER_JIN) / 30
  const dietDeficit = typeof plannedIntake === 'number' && plannedIntake > 0
    ? dailyNaturalBurn - plannedIntake
    : null
  const kcalPerKm = KCAL_PER_KM_PER_KG * weightKg
  const remainingDaily = dietDeficit === null ? null : needDaily - dietDeficit
  const requiredMonthlyKm = remainingDaily === null ? null : Math.max(0, (remainingDaily * 30) / kcalPerKm)
  const projectedLossJin = plannedMonthlyKm === null ? null
    : ((dietDeficit ?? 0) + runDailyAvg({ monthlyKm: plannedMonthlyKm, weightKg })) * 30 / KCAL_PER_JIN
  return { needDaily, dietDeficit, remainingDaily, requiredMonthlyKm, projectedLossJin }
}
