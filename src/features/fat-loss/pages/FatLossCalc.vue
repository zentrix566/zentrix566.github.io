<template>
  <section class="section page-section fatloss-page">
    <div class="container">
      <header class="fl-head">
        <RouterLink to="/" class="back">← 返回主页</RouterLink>
        <p class="eyebrow">Fat Loss Calc</p>
        <h1>减脂计算器</h1>
        <p class="fl-subtitle">
          四步算清减脂账：基础消耗 → 目标倒推 → 单次运动掉秤拆解 → 两个月体重的真实缺口。
          只填一个体重就能用；身高、出生年等选填后换精确公式。所有结果均为估算（误差 ±10–15%），只看方向和差距。
        </p>
      </header>

      <!-- 一、基础参数 -->
      <article class="card fl-card">
        <h2 class="fl-title"><span class="fl-step">一</span>基础参数 → 基础消耗</h2>
        <div class="fl-grid">
          <label class="field">
            体重（斤）
            <input v-model.number="weightJin" type="number" inputmode="decimal" min="40" max="500" step="0.1" placeholder="如 150">
          </label>
        </div>
        <p class="fl-opt-label">选填——填了按 Mifflin-St Jeor 公式精确算，不填按 26 kcal/kg 粗估；基础参数只保存在你浏览器本地，下次打开自动带入：</p>
        <div class="fl-grid fl-optional">
          <label class="field">
            性别
            <select v-model="gender">
              <option value="male">男</option>
              <option value="female">女</option>
            </select>
          </label>
          <label class="field">
            出生年份
            <input v-model.number="birthYear" type="number" inputmode="numeric" min="1930" max="2015" placeholder="如 1990">
          </label>
          <label class="field">
            身高（cm）
            <input v-model.number="heightCm" type="number" inputmode="numeric" min="120" max="230" placeholder="如 175">
          </label>
          <label class="field">
            日常活动
            <select v-model="activityKey">
              <option v-for="a in ACTIVITY_LEVELS" :key="a.key" :value="a.key">{{ a.label }}</option>
            </select>
          </label>
        </div>
        <div v-if="weightReady" class="fl-result">
          <ul class="stat-lines">
            <li><span>体重折算</span><strong>{{ f1(weightJin) }} 斤 = {{ f1(weightKg) }} kg</strong></li>
            <li v-if="bmiValue !== null">
              <span>BMI（需填身高）</span>
              <strong :class="bmiToneClass">{{ f1(bmiValue) }}（{{ bmiInfo.label }}）</strong>
            </li>
            <li v-if="stdWeightJin !== null">
              <span>标准体重（{{ gender === 'female' ? '女' : '男' }}）</span>
              <strong :class="stdCompare ? stdCompare.cls : ''">≈ {{ round(stdWeightJin) }} 斤（正常 {{ round(stdRangeJin[0]) }}–{{ round(stdRangeJin[1]) }}）{{ stdCompare ? '，' + stdCompare.text : '' }}</strong>
            </li>
            <li v-if="bodyDetailReady"><span>基础代谢 BMR</span><strong>≈ {{ round(baseBmr) }} kcal/天</strong></li>
            <li>
              <span>自然消耗（不含跑步）</span>
              <strong>≈ {{ round(baseNatural) }} kcal/天{{ bodyDetailReady ? '' : '（粗估）' }}</strong>
            </li>
          </ul>
          <p class="form-hint">
            <template v-if="bodyDetailReady">
              自然消耗 = BMR（Mifflin-St Jeor）+ 日常活动（{{ activeLevel.label }} {{ activeLevel.neat }} kcal）。
            </template>
            <template v-else>
              只填体重时按 26 kcal/kg 粗估；这是完全不跑步时的每天开销，后面的缺口和目标都拿它当基准。
            </template>
          </p>
          <div v-if="bmiInfo && bmiInfo.key === 'under'" class="fl-banner danger">
            ⚠️ BMI 偏瘦：这个计算器是为减脂设计的，热量缺口、减重目标这些板块对你不适用——偏瘦的人继续开缺口掉的主要是肌肉，还会影响免疫和激素。想改善体成分，方向是力量训练 + 足量蛋白质「增肌塑形」；体重还在往下掉请咨询医生或营养师。
          </div>
          <div v-else-if="bmiInfo && bmiInfo.key === 'normal'" class="fl-banner warn">
            BMI 正常：工具仍可用，但缺口和目标要按温和口径来（见板块二的提醒），优先保蛋白质和力量训练防掉肌肉。
          </div>
          <p v-if="bmiValue !== null" class="form-hint">
            BMI 只看身高体重，分不出肌肉和脂肪、也不体现性别：同 BMI 下女性体脂天然更高，健身增肌的男性常被误判成超重——更准的判据是腰围（男 85 cm 以下、女 80 cm 以下，超过就是中心型肥胖）和体脂率。
            上面的标准体重用分性别公式：男（身高 − 80）× 0.7、女（身高 − 70）× 0.6，±10% 算正常范围。
          </p>
        </div>
        <p v-else class="form-hint">先填体重——只填这一个，下面的板块就都能用了。</p>
      </article>

      <!-- 二、目标倒推 -->
      <article class="card fl-card">
        <h2 class="fl-title"><span class="fl-step">二</span>目标倒推 → 缺口和跑量</h2>
        <div class="fl-grid">
          <label class="field">
            目标减重（斤/月）
            <input v-model.number="targetJin" type="number" inputmode="decimal" min="0" max="30" step="0.5" placeholder="如 3">
          </label>
          <label class="field">
            计划日均摄入（kcal，选填）
            <input v-model.number="plannedIntake" type="number" inputmode="numeric" min="800" max="6000" placeholder="不填按吃够自然消耗算">
          </label>
          <label class="field">
            计划月跑量（km，选填）
            <input v-model.number="plannedKm" type="number" inputmode="decimal" min="0" max="1000" step="1" placeholder="如 120">
          </label>
        </div>
        <div v-if="goalReady" class="fl-result">
          <div v-if="bmiInfo && bmiInfo.key === 'under'" class="fl-banner danger">
            ⚠️ BMI 偏瘦：不建议设减重目标，下面算出的缺口和跑量请当作参考数字而不是行动建议——先把体重稳住，目标换成「增肌塑形」更合适。
          </div>
          <div v-else-if="bmiInfo && bmiInfo.key === 'normal'" class="fl-banner warn">
            BMI 正常：目标建议控制在每月 2 斤以内、缺口不超过 300–500 kcal；如果追求的是体型而不是体重数字，重点应放在力量训练和蛋白质上，而不是加大缺口。
          </div>
          <ul class="stat-lines">
            <li><span>需要的日均缺口</span><strong>≈ {{ round(goal.needDaily) }} kcal（≈ 每天 {{ round(goal.needDaily / 7.7) }} g 脂肪）</strong></li>
            <li v-if="goal.dietDeficit !== null">
              <span>饮食可开缺口</span>
              <strong :class="goal.dietDeficit <= 0 ? 'up' : ''">{{ round(goal.dietDeficit) }} kcal/天</strong>
            </li>
            <li v-if="runOnlyKm !== null && goal.dietDeficit === null">
              <span>全靠跑步需要月跑量</span><strong>≈ {{ round(runOnlyKm) }} km</strong>
            </li>
            <li v-else-if="goal.requiredMonthlyKm !== null">
              <span>{{ goal.requiredMonthlyKm > 0 ? '还需要月跑量' : '跑量需求' }}</span>
              <strong>{{ goal.requiredMonthlyKm > 0 ? `≈ ${round(goal.requiredMonthlyKm)} km（周均 ${f1(goal.requiredMonthlyKm / 4.33)} km）` : '饮食缺口已够，不跑也达标' }}</strong>
            </li>
            <li v-if="goal.projectedLossJin !== null">
              <span>按计划跑量预计月减</span>
              <strong :class="goal.projectedLossJin < targetJin ? 'up' : ''">≈ {{ f1(goal.projectedLossJin) }} 斤</strong>
            </li>
          </ul>
          <p class="form-hint">{{ goalVerdict }}</p>

          <h3 class="fl-sub">这 {{ f1(targetJin) }} 斤脂肪相当于</h3>
          <ul class="stat-lines">
            <li v-for="row in fatFacts" :key="row.label">
              <span>{{ row.label }}</span><strong>{{ row.value }}</strong>
            </li>
          </ul>
        </div>
        <p v-else class="form-hint">{{ goalHintIdle }}</p>

        <template v-if="weightReady">
          <h3 class="fl-sub">热量 ↔ 脂肪 ↔ 里程换算（按当前体重 {{ f1(weightKg) }} kg）</h3>
          <div class="table-wrap">
            <table class="fl-table">
              <thead>
                <tr><th>热量</th><th>身体脂肪</th><th>跑步里程</th><th>直观参照</th></tr>
              </thead>
              <tbody>
                <tr v-for="row in convertRows" :key="row.kcal">
                  <td>{{ row.kcal }} kcal</td><td>{{ row.fatText }}</td><td>≈ {{ f1(row.km) }} km</td><td class="muted">{{ row.ref }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="form-hint">横向换算：热量 ÷ 7.7 = 脂肪克数，热量 ÷ {{ round(1.02 * weightKg) }} = 跑步公里数。少吃一个花卷 = 少跑 1.2 km。</p>
        </template>
      </article>

      <!-- 三、单次运动掉秤拆解（跑步 / 散步） -->
      <article class="card fl-card">
        <h2 class="fl-title"><span class="fl-step">三</span>单次运动 → 掉秤拆解</h2>
        <div class="fl-mode" role="group" aria-label="运动类型">
          <button type="button" :class="{ active: mode === 'run' }" @click="setMode('run')">🏃 跑步</button>
          <button type="button" :class="{ active: mode === 'walk' }" @click="setMode('walk')">🚶 散步</button>
        </div>
        <div class="fl-grid">
          <label class="field">
            距离（km{{ mode === 'walk' ? '，选填' : '' }}）
            <input v-model.number="runDist" type="number" inputmode="decimal" min="0" max="300" step="0.01" :placeholder="mode === 'walk' ? '不填按 13.5 分/km 折算' : '如 10'">
          </label>
          <label class="field">
            用时·时{{ mode === 'walk' ? '' : '（选填）' }}
            <input v-model.number="runHours" type="number" inputmode="numeric" min="0" max="12" placeholder="如 1">
          </label>
          <label class="field">
            用时·分{{ mode === 'walk' ? '' : '（选填）' }}
            <input v-model.number="runMin" type="number" inputmode="numeric" min="0" max="59" placeholder="如 30">
          </label>
          <label class="field">
            爬升（m，选填）
            <input v-model.number="climbM" type="number" inputmode="numeric" min="0" max="9000" placeholder="如 100">
          </label>
          <label v-if="mode === 'run'" class="field">
            强度{{ paceMinPerKm !== null && !userPickedIntensity ? '（按配速自动）' : '' }}
            <select v-model="intensityKey" @change="userPickedIntensity = true">
              <option v-for="i in INTENSITIES" :key="i.key" :value="i.key">{{ i.label }}</option>
            </select>
          </label>
          <label class="field">
            实测掉秤（斤，选填）
            <input v-model.number="measuredJin" type="number" inputmode="decimal" min="0" max="20" step="0.1" placeholder="跑前跑后称一称">
          </label>
        </div>
        <template v-if="runReady">
          <p class="form-hint intensity-hint">
            {{ mode === 'walk' ? '散步口径' : '当前强度' }}：{{ bd.intensity.hint }}<template v-if="paceMinPerKm !== null && mode === 'run'">；配速 {{ paceText(paceMinPerKm) }}/km</template>；总消耗 ≈ {{ round(bd.totalKcal) }} kcal ＝ {{ f1(effDistance) }} km × 每公里 ≈ {{ round(kcalPerKmNow) }} kcal<template v-if="climbKcal > 0"> + 爬升 ≈ {{ round(climbKcal) }} kcal</template><template v-if="!isPos(runDist)">（距离按 {{ mode === 'walk' ? 13.5 : 7 }} 分/km 由用时折算）</template><template v-if="fatCompareMin !== null">；这些脂肪 ≈ 跑步 {{ round(fatCompareMin) }} 分钟的量</template>。
          </p>
          <div class="run-viz">
            <div class="donut-side">
              <svg
                class="donut"
                :class="{ 'has-sel': activeSegInfo }"
                viewBox="0 0 42 42"
                role="img"
                aria-label="掉秤占比环形图，点击扇区查看说明"
              >
                <circle class="donut-ring" cx="21" cy="21" r="15.9155" pathLength="100" />
                <circle
                  v-for="seg in donutSegs"
                  :key="seg.key"
                  class="donut-seg"
                  :class="{ active: activeSeg === seg.key }"
                  cx="21"
                  cy="21"
                  r="15.9155"
                  pathLength="100"
                  :stroke="seg.color"
                  :stroke-dasharray="`${seg.pct} ${100 - seg.pct}`"
                  :stroke-dashoffset="seg.offset"
                  :aria-label="`${seg.label} ${round(seg.g)} 克，占 ${pct(seg.share)}`"
                  @click="activeSeg = activeSeg === seg.key ? null : seg.key"
                >
                  <title>{{ seg.label }}：{{ round(seg.g) }} g（{{ pct(seg.share) }}）——{{ seg.after }}</title>
                </circle>
                <text class="donut-cap" x="21" y="17.5">合计掉秤</text>
                <text class="donut-main" x="21" y="24">{{ round(bd.totalLoss) }} g</text>
                <text class="donut-cap" x="21" y="29.5">≈ {{ f1(bd.totalLoss / 500) }} 斤</text>
              </svg>
              <p class="donut-info" :class="{ sel: activeSegInfo }">
                <template v-if="activeSegInfo">
                  <span class="dot" :style="{ background: activeSegInfo.color }"></span>
                  <strong>{{ activeSegInfo.label }}</strong>：{{ round(activeSegInfo.g) }} g（{{ pct(activeSegInfo.share) }}）——{{ activeSegInfo.after }}
                </template>
                <template v-else>点环形图任一段，这里显示它是什么、占多少</template>
              </p>
            </div>
            <div class="table-wrap run-table">
              <table class="fl-table">
                <thead>
                  <tr><th>掉秤成分</th><th>重量</th><th>占比</th><th>跑完之后</th></tr>
                </thead>
                <tbody>
                  <tr>
                    <td><span class="dot" :style="{ background: SEG_COLOR.sweat }"></span>汗水 + 呼吸蒸发</td>
                    <td>{{ round(bd.sweat) }} g</td><td>{{ pct(bd.share.sweat) }}</td><td class="muted">喝水当天就回来</td>
                  </tr>
                  <tr>
                    <td><span class="dot" :style="{ background: SEG_COLOR.boundWater }"></span>糖原绑着的水</td>
                    <td>{{ round(bd.boundWater) }} g</td><td>{{ pct(bd.share.boundWater) }}</td><td class="muted">吃碳水糖原补满就回来</td>
                  </tr>
                  <tr>
                    <td><span class="dot" :style="{ background: SEG_COLOR.glycogen }"></span>糖原本体</td>
                    <td>{{ round(bd.glycogen) }} g</td><td>{{ pct(bd.share.glycogen) }}</td><td class="muted">下一餐就补上</td>
                  </tr>
                  <tr class="row-key">
                    <td><span class="dot" :style="{ background: SEG_COLOR.fat }"></span>脂肪</td>
                    <td>{{ round(bd.fat) }} g</td><td>{{ pct(bd.share.fat) }}</td><td>只要全天缺口在，唯一不回来的</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <p class="form-hint">
            <template v-if="bd.fromMeasured">按你的实测掉秤拆的：汗水 = 实测总重 − 其余三项。</template>
            <template v-else-if="bd.usedDefaultPace">没填用时，汗水按 7 分/km 折算（{{ bd.intensity.sweatPerMin }} g/分钟 × 7）。</template>
            <template v-else>汗水按 {{ bd.intensity.sweatPerMin }} g/分钟 × 用时估算。</template>
            {{ bd.sweatClamped ? '注意：实测比拆解还轻，多半是秤误差或强度档位选低了。' : (mode === 'walk' ? '散步基本不出汗，实测掉秤优先；脂肪那一行才是真减掉的。' : '填用时或实测掉秤更准；脂肪那一行才是真减掉的。') }}
          </p>
        </template>
        <p v-else class="form-hint">填距离或用时任一个即出拆解（只填用时按 {{ mode === 'walk' ? 13.5 : 7 }} 分/km 折算距离）；有跑前跑后体重就填实测掉秤，最准。</p>
      </article>

      <!-- 四、体重趋势 → 真实热量缺口 -->
      <article class="card fl-card">
        <h2 class="fl-title"><span class="fl-step">四</span>两个月体重 → 真实热量缺口</h2>
        <div class="fl-grid">
          <label class="field">
            上月末体重（斤）
            <input v-model.number="lastJin" type="number" inputmode="decimal" min="40" max="500" step="0.1" placeholder="如 152">
          </label>
          <label class="field">
            这月末体重（斤）
            <input v-model.number="thisJin" type="number" inputmode="decimal" min="40" max="500" step="0.1" placeholder="如 149">
          </label>
          <label class="field">
            间隔天数
            <input v-model.number="days" type="number" inputmode="numeric" min="1" max="400" placeholder="30">
          </label>
          <label class="field">
            月跑量（km，选填）
            <input v-model.number="monthlyKm" type="number" inputmode="decimal" min="0" max="1000" step="0.1" placeholder="如 80">
          </label>
        </div>
        <div v-if="trendReady" class="fl-result">
          <ul class="stat-lines">
            <li>
              <span>体重变化</span>
              <strong :class="trendDaily > 0 ? 'up' : 'down'">{{ signed(trendJin) }} 斤（{{ signed(trendJin / 2) }} kg）</strong>
            </li>
            <li>
              <span>日均盈亏</span>
              <strong :class="trendDaily > 0 ? 'up' : 'down'">{{ signed(round(trendDaily)) }} kcal/天</strong>
            </li>
            <li v-if="runDaily !== null">
              <span>跑步摊平贡献</span><strong>≈ {{ round(runDaily) }} kcal/天</strong>
            </li>
            <li v-if="dietDaily !== null">
              <span>饮食侧盈亏</span>
              <strong :class="dietDaily > 0 ? 'up' : 'down'">{{ signed(round(trendDaily) - round(runDaily)) }} kcal/天</strong>
            </li>
          </ul>
          <p class="form-hint">{{ trendVerdict }}</p>
        </div>
        <p v-else class="form-hint">
          正 = 盈余在涨，负 = 缺口在掉。{{ isPos(monthlyKm) && !weightReady ? '把体重填进第一板块，就能把跑量摊进这笔账里。' : '月末体重 + 月跑量填进来，就能看出这趋势是跑步的功劳还是饮食的锅。' }}
        </p>
      </article>

      <!-- 健康小知识 -->
      <article class="card fl-card">
        <h2 class="fl-title"><span class="fl-step">?</span>常见疑问 · 健康小知识</h2>
        <p class="form-hint faq-lead">点一个问题展开答案，都来自减脂笔记里的原理章节。</p>
        <div class="faq-grid">
          <div v-for="(item, i) in knowledgeItems" :key="i" class="faq-item" :class="{ open: openK.has(i) }">
            <button type="button" class="faq-q" :aria-expanded="openK.has(i)" @click="toggleK(i)">
              <span class="faq-text">{{ item.q }}</span>
              <span class="faq-arrow">{{ openK.has(i) ? '−' : '+' }}</span>
            </button>
            <p v-show="openK.has(i)" class="faq-a">{{ item.a }}</p>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import {
  ACTIVITY_LEVELS, INTENSITIES, KCAL_PER_JIN, KCAL_PER_M_CLIMB,
  KCAL_PER_KM_PER_KG, WALK_KCAL_PER_KM_PER_KG, DEFAULT_PACE_MIN_PER_KM, WALK_PACE_MIN_PER_KM,
  bmr, roughNaturalBurn, bmi, bmiCategory, standardWeight, activityBreakdown, trendDeficit, runDailyAvg, goalPlan
} from '../utils/energy.js'
import { knowledgeItems } from '../data/knowledge.js'

// 减脂计算器：输入即算，无提交按钮、不存历史；体重一律以斤输入，内部折算 kg。
// 极简口径：只填体重，其余板块各自的最少输入即可出结果；身高/出生年选填换精确 BMR。
const currentYear = new Date().getFullYear()

// 基础参数只存在本地浏览器（不进任何服务器/仓库），下次打开自动带入；其余板块输入不落盘
const STORAGE_KEY = 'fat-loss:profile'

function loadProfile() {
  try {
    const d = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (!d || typeof d !== 'object') return null
    const out = {}
    if (d.gender === 'male' || d.gender === 'female') out.gender = d.gender
    if (Number.isFinite(d.birthYear)) out.birthYear = d.birthYear
    if (Number.isFinite(d.heightCm)) out.heightCm = d.heightCm
    if (Number.isFinite(d.weightJin) && d.weightJin > 0) out.weightJin = d.weightJin
    if (ACTIVITY_LEVELS.some((a) => a.key === d.activityKey)) out.activityKey = d.activityKey
    return Object.keys(out).length ? out : null
  } catch {
    return null
  }
}

const savedProfile = loadProfile()
const gender = ref(savedProfile?.gender ?? 'male')
const birthYear = ref(savedProfile?.birthYear ?? '')
const heightCm = ref(savedProfile?.heightCm ?? '')
const weightJin = ref(savedProfile?.weightJin ?? '')
const activityKey = ref(savedProfile?.activityKey ?? 'office')

watch([gender, birthYear, heightCm, weightJin, activityKey], () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      gender: gender.value,
      birthYear: birthYear.value,
      heightCm: heightCm.value,
      weightJin: weightJin.value,
      activityKey: activityKey.value
    }))
  } catch {
    // 隐私模式等写入失败时静默忽略，仅本次会话生效
  }
})

const lastJin = ref('')
const thisJin = ref('')
const days = ref(30)
const monthlyKm = ref('')

const runDist = ref('')
const runHours = ref('')
const runMin = ref('')
const climbM = ref('')
const intensityKey = ref('easy')
const measuredJin = ref('')
// 板块四运动类型：run 跑步（按距离）| walk 散步（按时间）
const mode = ref('run')

function setMode(next) {
  mode.value = next
  // 散步固定用散步档（脂肪占比 65%、基本不出汗），跑步档恢复默认轻松跑
  intensityKey.value = next === 'walk' ? 'walk' : 'easy'
}

const targetJin = ref('')
const plannedIntake = ref('')
const plannedKm = ref('')

const openK = ref(new Set())

const SEG_COLOR = {
  sweat: '#4d8fd1',
  boundWater: '#93bde4',
  glycogen: '#e3a83b',
  fat: '#d4452f'
}

const isPos = (n) => Number.isFinite(n) && n > 0
// 允许 0 的选填数字（爬升、跑量、用时）
const has = (n) => Number.isFinite(n) && n >= 0

const weightReady = computed(() => isPos(weightJin.value))
const weightKg = computed(() => (Number.isFinite(weightJin.value) ? weightJin.value / 2 : 0))
const activeLevel = computed(() => ACTIVITY_LEVELS.find((a) => a.key === activityKey.value) ?? ACTIVITY_LEVELS[1])
const bodyDetailReady = computed(() =>
  isPos(heightCm.value) && Number.isInteger(birthYear.value) && birthYear.value >= 1930 && birthYear.value <= currentYear - 5
)

const bodyParams = computed(() => ({
  weightKg: weightKg.value,
  heightCm: heightCm.value,
  age: currentYear - birthYear.value,
  gender: gender.value
}))
const baseBmr = computed(() => (bodyDetailReady.value ? bmr(bodyParams.value) : null))
const baseNatural = computed(() => (bodyDetailReady.value
  ? baseBmr.value + activeLevel.value.neat
  : roughNaturalBurn(weightKg.value)))

// BMI 分级提醒：这套缺口减重口径适合超重及以上人群；正常/偏瘦给不同强度的提醒
const bmiValue = computed(() => (weightReady.value && isPos(heightCm.value) ? bmi(weightKg.value, heightCm.value) : null))
const bmiInfo = computed(() => (bmiValue.value !== null ? bmiCategory(bmiValue.value) : null))
const BMI_TONE_CLASS = { ok: 'down', warn: 'warn', bad: 'up' }
const bmiToneClass = computed(() => (bmiInfo.value ? BMI_TONE_CLASS[bmiInfo.value.tone] : ''))

// 标准体重（分男女公式）与对比：BMI 分级线男女通用，「该多重」的参照才分性别
const stdWeightJin = computed(() => (isPos(heightCm.value) ? standardWeight(heightCm.value, gender.value) * 2 : null))
const stdRangeJin = computed(() => (stdWeightJin.value !== null ? [stdWeightJin.value * 0.9, stdWeightJin.value * 1.1] : null))
const stdCompare = computed(() => {
  if (stdWeightJin.value === null || !weightReady.value) return null
  const [lo, hi] = stdRangeJin.value
  // 和正常范围比，不和标准体重中点比：范围内就算正常，出了范围只报超出/低于的那一段
  if (weightJin.value > hi) return { text: `超出正常上限 ${round(weightJin.value - hi)} 斤`, cls: 'up' }
  if (weightJin.value < lo) return { text: `低于正常下限 ${round(lo - weightJin.value)} 斤`, cls: 'up' }
  return { text: '你在正常范围内', cls: 'down' }
})

// 四、体重趋势（只靠两个月体重即可，跑量摊平需要体重）
const daysSafe = computed(() => (Number.isFinite(days.value) && days.value >= 1 ? days.value : 30))
const trendJin = computed(() => thisJin.value - lastJin.value)
const trendDaily = computed(() => {
  if (!isPos(lastJin.value) || !isPos(thisJin.value)) return null
  return trendDeficit({ deltaJin: trendJin.value, days: daysSafe.value })
})
const trendReady = computed(() => trendDaily.value !== null)
const runDaily = computed(() => {
  if (!weightReady.value || !isPos(monthlyKm.value)) return null
  return runDailyAvg({ monthlyKm: monthlyKm.value, weightKg: weightKg.value })
})
const dietDaily = computed(() => (trendDaily.value !== null && runDaily.value !== null
  ? trendDaily.value - runDaily.value
  : null))

const trendVerdict = computed(() => {
  const t = trendDaily.value
  if (t === null) return ''
  const monthJin = (t * 30) / KCAL_PER_JIN
  if (Math.abs(t) <= 25) {
    return `两个月体重基本持平（折合每月 ${f1(monthJin)} 斤）。${runDaily.value !== null
      ? `跑步 ≈ ${round(runDaily.value)} kcal/天 正好抵掉饮食的小盈余；想开始掉秤，每天再多开 300–500 kcal 缺口。`
      : '想开始掉秤，每天开 300–500 kcal 缺口就够。'}`
  }
  if (t < 0) {
    const share = runDaily.value !== null
      ? `跑步贡献占 ${pct(Math.min(runDaily.value / -t, 1))}，`
      : ''
    const dietNote = dietDaily.value === null ? ''
      : dietDaily.value < -25
        ? `饮食侧自己也在开 ${round(-dietDaily.value)} kcal 缺口——跑步是锦上添花，这个节奏可持续。`
        : dietDaily.value > 25
          ? '缺口其实全靠跑步撑着，饮食侧还在盈余——跑量一掉体重就会回来，收紧摄入才是根。'
          : '饮食与跑步刚好打平，各占一半。'
    return `趋势在掉：实际每天缺口 ${round(-t)} kcal（折合每月 ${f1(-monthJin)} 斤）。${share}${dietNote}`
  }
  if (bmiInfo.value && bmiInfo.value.key === 'under') {
    return `趋势在涨：实际每天盈余 ${round(t)} kcal（折合每月 +${f1(monthJin)} 斤）。对 BMI 偏瘦的人来说，体重往上走通常是好事，这笔盈余不用急着「收回来」。`
  }
  return `趋势在涨：实际每天盈余 ${round(t)} kcal（折合每月 +${f1(monthJin)} 斤）。${runDaily.value !== null
    ? `就算有跑步抵掉 ${round(runDaily.value)} kcal，饮食每天仍多吃约 ${round(t + runDaily.value)} kcal——把这笔吃超收回来，比加跑量划算。`
    : '先把吃超的部分收回来，再谈加跑量。'}`
})

// 单次运动拆解（板块三）：跑步按距离（用时选填），散步按时间（距离选填，不填按 13.5 分/km 折算）
const runMinutes = computed(() =>
  (has(runHours.value) ? runHours.value : 0) * 60 + (has(runMin.value) ? runMin.value : 0)
)
const climbKcal = computed(() => (has(climbM.value) ? KCAL_PER_M_CLIMB * climbM.value : 0))
// 每公里消耗系数（随运动类型切换）：跑步 1.02、散步 0.93，均乘体重
const kcalPerKmNow = computed(() => (mode.value === 'walk' ? WALK_KCAL_PER_KM_PER_KG : KCAL_PER_KM_PER_KG) * weightKg.value)
// 配速（分/km）：距离和用时齐了才算得出来
const paceMinPerKm = computed(() => (isPos(runDist.value) && runMinutes.value > 0 ? runMinutes.value / runDist.value : null))

// 按配速自动选强度档（阈值来自燃脂区间表）：≤5:30 高强度、5:30–6:30 中等、6:30–7:30 轻松、更慢超轻松
function paceBucketKey(pace) {
  if (pace <= 5.5) return 'hard'
  if (pace <= 6.5) return 'moderate'
  if (pace <= 7.5) return 'easy'
  return 'walk'
}

// 手动改过强度档就不再自动覆盖，改距离/用时后恢复自动联动
const userPickedIntensity = ref(false)
watch([paceMinPerKm, mode], () => {
  if (mode.value !== 'run' || userPickedIntensity.value) return
  const pace = paceMinPerKm.value
  // 配速算不出来（缺距离或缺用时）时回默认轻松跑
  intensityKey.value = pace !== null ? paceBucketKey(pace) : 'easy'
})
watch([runDist, runHours, runMin], () => {
  userPickedIntensity.value = false
})

function paceText(pace) {
  const min = Math.floor(pace)
  let sec = Math.round((pace - min) * 60)
  let minOut = min
  if (sec === 60) {
    minOut += 1
    sec = 0
  }
  return `${minOut}'${String(sec).padStart(2, '0')}"`
}
// 距离或用时任填其一：没填距离时按时长折算（散步 13.5 分/km，跑步 7 分/km）
const effDistance = computed(() => {
  if (isPos(runDist.value)) return runDist.value
  if (runMinutes.value > 0) {
    return runMinutes.value / (mode.value === 'walk' ? WALK_PACE_MIN_PER_KM : DEFAULT_PACE_MIN_PER_KM)
  }
  return runDist.value
})
const runReady = computed(() => weightReady.value && (isPos(runDist.value) || runMinutes.value > 0))

const bd = computed(() => activityBreakdown({
  weightKg: weightKg.value,
  distanceKm: effDistance.value,
  climbM: has(climbM.value) ? climbM.value : 0,
  minutes: runMinutes.value,
  intensityKey: intensityKey.value,
  mode: mode.value,
  measuredLossG: isPos(measuredJin.value) ? measuredJin.value * 500 : null
}))

// 散步烧的脂肪折算成轻松跑的分钟数（跑步 1 小时 ≈ 散步 2 小时的脂肪量）
const fatCompareMin = computed(() => {
  if (mode.value !== 'walk' || !runReady.value || runMinutes.value <= 0) return null
  const runFatPerMin = (KCAL_PER_KM_PER_KG * weightKg.value / DEFAULT_PACE_MIN_PER_KM) * INTENSITIES[1].fatRatio / 9
  return bd.value.fat / runFatPerMin
})

// 环形占比图：四段从汗水到脂肪依次排列，pathLength=100 让 dasharray 直接用百分比。
// 点击扇区在高亮的同时把这块的说明显示在图下方。
const SEG_META = {
  sweat: { label: '汗水 + 呼吸蒸发', after: '喝水当天就回来' },
  boundWater: { label: '糖原绑着的水', after: '吃碳水糖原补满就回来' },
  glycogen: { label: '糖原本体', after: '下一餐就补上' },
  fat: { label: '脂肪', after: '只要全天缺口在，唯一不回来的' }
}
const donutSegs = computed(() => {
  if (!runReady.value) return []
  const bdv = bd.value
  const items = [
    { key: 'sweat', color: SEG_COLOR.sweat, share: bdv.share.sweat, g: bdv.sweat },
    { key: 'boundWater', color: SEG_COLOR.boundWater, share: bdv.share.boundWater, g: bdv.boundWater },
    { key: 'glycogen', color: SEG_COLOR.glycogen, share: bdv.share.glycogen, g: bdv.glycogen },
    { key: 'fat', color: SEG_COLOR.fat, share: bdv.share.fat, g: bdv.fat }
  ]
  let cum = 0
  return items.map((it) => {
    const p = Math.max(it.share * 100, 0)
    const seg = { ...it, ...SEG_META[it.key], pct: p, offset: ((25 - cum) % 100 + 100) % 100 }
    cum += p
    return seg
  })
})
const activeSeg = ref(null)
const activeSegInfo = computed(() => (donutSegs.value.find((s) => s.key === activeSeg.value) ?? null))

// 二、目标倒推
const goalReady = computed(() => weightReady.value && isPos(targetJin.value))
// 未填目标时的占位提示按 BMI 分档：偏瘦劝退、正常温和、超重以上维持原有建议
const goalHintIdle = computed(() => {
  if (bmiInfo.value && bmiInfo.value.key === 'under') return 'BMI 偏瘦不建议设减重目标——把精力放在力量训练和蛋白质上更合适。'
  if (bmiInfo.value && bmiInfo.value.key === 'normal') return '填目标减重（BMI 正常建议每月 ≤2 斤的温和目标），摄入和跑量选填，能填一个就多一条账。'
  return '填目标减重（建议每月 2–4 斤，贪快掉的多是水和肌肉），摄入和跑量选填，能填一个就多一条账。'
})
const goal = computed(() => goalPlan({
  targetJinPerMonth: targetJin.value,
  weightKg: weightKg.value,
  dailyNaturalBurn: baseNatural.value,
  plannedIntake: isPos(plannedIntake.value) ? plannedIntake.value : null,
  plannedMonthlyKm: has(plannedKm.value) ? plannedKm.value : null
}))
// 没填摄入时给「吃够自然消耗、缺口全靠跑步」的对照口径
const runOnlyKm = computed(() =>
  goalReady.value && goal.value.dietDeficit === null
    ? (goal.value.needDaily * 30) / (1.02 * weightKg.value)
    : null
)
const kcalPerKm = computed(() => 1.02 * weightKg.value)

const goalVerdict = computed(() => {
  const g = goal.value
  if (g.projectedLossJin === null) return ''
  const gap = targetJin.value - g.projectedLossJin
  if (gap <= 0.05) {
    const dietPart = g.dietDeficit !== null ? `饮食缺口 ${round(g.dietDeficit)} kcal/天` : '未填摄入'
    return `按当前计划（${dietPart} + 月跑量 ${round(plannedKm.value)} km）预计月减 ≈ ${f1(g.projectedLossJin)} 斤，目标 ${f1(targetJin.value)} 斤——能达成，且有富余可以留给聚餐弹性。`
  }
  const extraKcal = (gap * KCAL_PER_JIN) / 30
  const extraKm = (extraKcal * 30) / kcalPerKm.value
  return `按当前计划预计月减 ≈ ${f1(g.projectedLossJin)} 斤，离目标还差 ${f1(gap)} 斤——要么每天再少吃约 ${round(extraKcal)} kcal，要么每月再加跑约 ${round(extraKm)} km，两头各担一半最轻松。`
})

// 目标斤数的宏观体感，来自《每月 3–4 斤脂肪是什么概念》：体积/腰围/体脂率/跑步收益
const fatFacts = computed(() => {
  if (!goalReady.value) return null
  const n = targetJin.value
  return [
    { label: '热量', value: `≈ ${round(n * KCAL_PER_JIN)} kcal，约 ${round((n * KCAL_PER_JIN) / kcalPerKm.value)} km 跑量` },
    { label: '体积', value: `≈ ${f1(n * 0.556)} L，差不多 ${round(n)} 瓶 500 ml 矿泉水从腰上消失` },
    { label: '腰围', value: `约小 ${f1(n * 0.6)}–${f1(n * 1.3)} cm，裤腰从紧到合适最先被发现` },
    { label: '体脂率', value: `约降 ${f1(n * 0.5)} 个百分点，脸和下巴先看得出来` },
    { label: '跑步', value: `同样 effort 配速快 2–3 秒/公里，全马约白捡 ${f1(n)}–${f1(n * 1.5)} 分钟` },
    { label: '健康', value: '内脏脂肪先掉，对血压、空腹血糖有边际改善' }
  ]
})

// 换算参照表：按当前体重的每公里消耗动态生成
const convertRows = computed(() => [
  { kcal: 100, fatText: '约 13 g', ref: '一个花卷 / 一杯含糖饮料' },
  { kcal: 250, fatText: '约 32 g', ref: '一碗米饭' },
  { kcal: 500, fatText: '约 65 g', ref: '每天的温和目标缺口' },
  { kcal: 1000, fatText: '约 130 g', ref: '一次 11 km 的总消耗' },
  { kcal: KCAL_PER_JIN, fatText: '500 g（1 斤）', ref: '减掉 1 斤纯脂肪' },
  { kcal: KCAL_PER_JIN * 2, fatText: '1 kg（2 斤）', ref: '约一个月的跑量' }
].map((r) => ({ ...r, km: r.kcal / kcalPerKm.value })))

function toggleK(i) {
  const next = new Set(openK.value)
  if (next.has(i)) next.delete(i)
  else next.add(i)
  openK.value = next
}

function round(n) {
  return Math.round(n)
}

function f1(n) {
  return n.toFixed(1).replace(/\.0$/, '')
}

function pct(v) {
  return `${Math.round(v * 100)}%`
}

function signed(n) {
  return `${n > 0 ? '+' : ''}${f1(n)}`
}
</script>

<style scoped>
.fl-head {
  margin-bottom: 18px;
}

.fl-subtitle {
  color: var(--muted);
  font-size: 15px;
  line-height: 1.7;
  max-width: 640px;
}

.fl-card {
  margin-bottom: 22px;
}

.fl-title {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
  font-size: 18px;
}

.fl-step {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: var(--radius-pill);
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 14px;
  flex: none;
}

/* auto-fill：字段少时每个框保持固定轨道宽，不再通栏拉伸 */
.fl-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 12px 16px;
}

.fl-opt-label {
  margin: 14px 0 8px;
  font-size: 13px;
  color: var(--muted);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
}

.field input,
.field select {
  min-height: 38px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text);
  font-size: 15px;
  font-weight: 600;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.field input:hover,
.field select:hover {
  border-color: var(--muted);
}

.field input:focus,
.field select:focus {
  outline: 2px solid var(--primary-soft);
  border-color: var(--primary);
}

.fl-result {
  margin-top: 16px;
}

.stat-lines {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}

.stat-lines li {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
  padding: 8px 12px;
  background: var(--surface-soft);
  border-radius: var(--radius-sm);
  font-size: 14px;
}

.stat-lines span {
  color: var(--muted);
}

.stat-lines strong {
  font-size: 15px;
}

.stat-lines strong.up {
  color: var(--danger);
}

.stat-lines strong.down {
  color: #0f766e;
}

.stat-lines strong.warn {
  color: #b45309;
}

.fl-banner {
  margin-top: 12px;
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  font-size: 13px;
  line-height: 1.8;
}

.fl-banner.danger {
  background: var(--danger-soft);
  border-left: 4px solid var(--danger);
}

.fl-banner.warn {
  background: rgba(180, 83, 9, 0.08);
  border-left: 4px solid #b45309;
}

.intensity-hint {
  margin: 0 0 12px;
}

.fl-mode {
  display: inline-flex;
  margin-bottom: 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius-pill);
  overflow: hidden;
  width: max-content;
}

.fl-mode button {
  min-height: 36px;
  padding: 6px 18px;
  border: none;
  background: var(--surface);
  font-size: 14px;
  font-weight: 600;
  color: var(--muted);
  cursor: pointer;
}

.fl-mode button.active {
  background: var(--primary);
  color: #fff;
}

.run-viz {
  display: flex;
  align-items: center;
  gap: 24px;
  flex-wrap: wrap;
}

.donut {
  width: 168px;
  height: 168px;
  flex: none;
  transform: rotate(0deg);
}

.donut-ring {
  fill: none;
  stroke: var(--surface-soft);
  stroke-width: 6;
}

.donut-seg {
  fill: none;
  stroke-width: 6;
  stroke-linecap: butt;
  cursor: pointer;
  transition: opacity 0.15s, stroke-width 0.15s;
}

.donut-seg.active {
  stroke-width: 7.5;
}

.donut.has-sel .donut-seg:not(.active) {
  opacity: 0.45;
}

.donut-side {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  flex: none;
}

.donut-info {
  margin: 0;
  max-width: 210px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--muted);
  text-align: center;
}

.donut-info strong {
  color: var(--text);
}

.donut-cap {
  font-size: 4px;
  fill: var(--muted);
  text-anchor: middle;
  pointer-events: none;
}

.donut-main {
  font-size: 5.4px;
  font-weight: 700;
  fill: var(--text);
  text-anchor: middle;
  pointer-events: none;
}

.run-table {
  flex: 1 1 320px;
}

.run-table .fl-table {
  margin-top: 0;
}

.dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  margin-right: 7px;
  vertical-align: -1px;
}

.table-wrap {
  overflow-x: auto;
}

.fl-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
  margin-top: 12px;
}

.fl-table th,
.fl-table td {
  padding: 9px 12px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
}

.fl-table th {
  color: var(--muted);
  font-size: 13px;
}

.fl-table tbody tr:hover:not(.row-key) {
  background: var(--surface-soft);
}

.fl-table td.muted {
  color: var(--muted);
}

.fl-table .row-key td {
  background: var(--primary-soft);
  font-weight: 700;
}

.fl-sub {
  margin: 22px 0 10px;
  font-size: 15px;
}

.form-hint {
  margin: 10px 0 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.7;
}

.faq-lead {
  margin: -6px 0 14px;
}

.faq-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
}

.faq-item {
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  align-self: start;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.faq-item:hover {
  border-color: var(--primary);
  box-shadow: var(--shadow);
}

.faq-item.open {
  border-color: var(--primary);
  background: var(--surface-soft);
}

.faq-q {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 11px 12px;
  border: none;
  background: none;
  cursor: pointer;
  text-align: left;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.faq-q:hover {
  color: var(--primary);
}

.faq-text {
  flex: 1;
  line-height: 1.5;
}

.faq-arrow {
  flex: none;
  color: var(--primary);
  font-weight: 700;
}

.faq-a {
  margin: 0;
  padding: 0 12px 12px;
  font-size: 13px;
  line-height: 1.8;
  color: var(--muted);
}

@media (max-width: 620px) {
  .stat-lines li {
    flex-direction: column;
    gap: 2px;
  }

  .run-viz {
    justify-content: center;
  }
}
</style>
