<template>
  <section class="section page-section ap-page">
    <div class="container">
      <div class="ap-panel">
        <header>
          <RouterLink to="/" class="back">← 返回主页</RouterLink>
          <p class="eyebrow">Approval Flow</p>
          <h1>AI 公文审批模拟器</h1>
          <p class="ap-subtitle">一纸请示，层层上会。看它在随机等待、AI 批复与偶尔的打回里旅行多久才能办结。</p>
        </header>

        <!-- 设置阶段：选模板、定环节、写标题 -->
        <div v-if="phase === 'setup'" class="ap-setup">
          <div class="ap-field">
            <p class="ap-label">岗位模板（办结单样式随之变化）</p>
            <div class="ap-templates">
              <button
                v-for="t in TEMPLATES"
                :key="t.key"
                type="button"
                class="ap-template"
                :class="{ active: t.key === templateKey }"
                @click="templateKey = t.key"
              >
                <span class="ap-template-emoji">{{ t.emoji }}</span>
                <strong>{{ t.name }}</strong>
                <small>{{ t.desc }}</small>
              </button>
            </div>
          </div>

          <div class="ap-field">
            <p class="ap-label">
              审批环节
              <strong class="ap-steps-num">{{ steps }} 级</strong>
            </p>
            <input v-model.number="steps" type="range" min="3" :max="maxSteps" step="1">
            <div class="ap-range-scale">
              <span>3 级</span>
              <span>{{ maxSteps }} 级（到顶）</span>
            </div>
          </div>

          <div class="ap-field">
            <p class="ap-label">公文标题</p>
            <div class="ap-title-row">
              <input
                v-model="title"
                type="text"
                maxlength="40"
                placeholder="自定义标题，留空则随机"
                @keydown.enter="startRun"
              >
              <button class="btn" type="button" @click="randomizeTitle">🎲 随机标题</button>
            </div>
          </div>

          <div class="ap-start-row">
            <button class="btn btn--primary ap-start" type="button" @click="startRun">开始走流程 →</button>
            <button
              class="btn ap-key-btn"
              :class="{ 'is-on': hasKey }"
              type="button"
              :title="hasKey ? '已配置 AI 直连 Key，点击管理' : '配置 AI 直连 Key，线上也能用 AI'"
              @click="openKeyModal"
            >🔑 {{ hasKey ? 'Key 已配置' : 'AI Key' }}</button>
          </div>
          <p class="ap-hint">
            每级批复由大模型即兴生成，运行时在页顶显示当前 AI 通道（直连 Key / 开发代理 / 本地语料）；
            每环约 15% 概率被打回，补正材料后自动二次提交；
            等待时长按 8 小时 = 1 个工作日折算，办结后按模板出政府红头 / 企业 / 高校三种办结单。
          </p>
        </div>

        <!-- 运行阶段：流程逐级点亮，被打回时插一条补正重报 -->
        <div v-else class="ap-run">
          <div class="ap-run-head">
            <div class="ap-run-title">
              <span class="ap-run-doc">《{{ runTitle }}》</span>
              <small>
                {{ runTemplate.emoji }} {{ runTemplate.name }} · {{ totalRanks }} 级审批<template v-if="rejectCount"> · 已打回 {{ rejectCount }} 次</template>
                <template v-if="aiChannel"> · AI：{{ channelLabel }}</template>
              </small>
            </div>
            <div class="ap-run-actions">
              <button v-if="finished" class="btn btn--primary" type="button" @click="showModal = true">查看办结单</button>
              <button class="btn" type="button" @click="cancelRun">{{ finished ? '重新配置' : '取消' }}</button>
            </div>
          </div>

          <div class="ap-progress">
            <div class="ap-bar"><div class="ap-bar-fill" :style="{ width: progressPercent }"></div></div>
            <div class="ap-progress-meta">
              <span>已批 {{ passedCount }} / {{ totalRanks }} 环</span>
              <span>累计等待 <strong>{{ formatDuration(elapsedHours) }}</strong></span>
            </div>
          </div>

          <p v-if="offline" class="ap-offline">⚠️ AI 接口暂不可用，后续批复切换为本地随机语料。</p>

          <ol ref="listRef" class="ap-flow">
            <li
              v-for="ev in runEvents"
              :key="ev.id"
              class="ap-step"
              :class="[`is-${ev.status}`, eventClass(ev)]"
            >
              <!-- 审批环节 -->
              <template v-if="ev.kind === 'review'">
                <div class="ap-step-rank">
                  <span class="ap-step-no">{{ ev.rankIdx + 1 }}</span>
                  <span class="ap-step-rank-name">{{ ev.rank }}</span>
                  <span class="ap-step-name">{{ ev.name }}</span>
                  <span v-if="ev.attempt > 0" class="ap-retry-tag">第 {{ ev.attempt + 1 }} 次报送</span>
                </div>
                <div class="ap-step-body">
                  <template v-if="ev.status === 'done'">
                    <span v-if="stampOf(ev.comment)" class="ap-stamp" :class="{ 'is-reject': ev.verdict === 'reject' }">{{ stampOf(ev.comment) }}</span>
                    <p class="ap-step-comment">{{ ev.comment }}</p>
                    <p class="ap-step-time">
                      等待 {{ formatDuration(ev.hours) }}<template v-if="ev.reason"> · {{ ev.reason }}</template>
                      <span v-if="ev.local" class="ap-local-tag">本地语料</span>
                    </p>
                  </template>
                  <p v-else-if="ev.status === 'active'" class="ap-step-waiting">
                    审批中<span class="ap-dots"><i>.</i><i>.</i><i>.</i></span>
                  </p>
                  <p v-else class="ap-step-idle">排队中</p>
                </div>
              </template>

              <!-- 打回后的补正重报 -->
              <template v-else>
                <div class="ap-step-rank">
                  <span class="ap-step-no">🔁</span>
                  <span class="ap-step-rank-name">补正重报</span>
                </div>
                <div class="ap-step-body">
                  <template v-if="ev.status === 'done'">
                    <p class="ap-step-comment">按上级意见补正材料，自动重新提交。</p>
                    <p class="ap-step-time">耗时 {{ formatDuration(ev.hours) }}</p>
                  </template>
                  <p v-else class="ap-step-waiting">补正材料中<span class="ap-dots"><i>.</i><i>.</i><i>.</i></span></p>
                </div>
              </template>
            </li>
          </ol>
        </div>
      </div>
    </div>

    <!-- AI Key 迷你弹窗 -->
    <div v-if="showKeyModal" class="ap-modal-mask" @click.self="showKeyModal = false">
      <div class="ap-modal ap-key-modal">
        <h3 class="ap-key-title">🔑 AI 直连 Key</h3>
        <p class="ap-key-hint">
          粘贴 DeepSeek Key（sk-…），保存后本地与线上均优先直连官方接口；
          Key 仅存本机浏览器 localStorage，不进代码仓库与构建产物。
        </p>
        <div class="ap-title-row">
          <input
            v-model="keyInput"
            type="password"
            placeholder="sk-…"
            @keydown.enter="saveKey"
          >
          <button class="btn btn--primary" type="button" @click="saveKey">保存</button>
        </div>
        <div class="ap-key-actions">
          <button v-if="hasKey" class="btn" type="button" @click="clearKey">清除已存 Key</button>
          <button class="btn" type="button" @click="showKeyModal = false">关闭</button>
        </div>
      </div>
    </div>

    <!-- 办结单弹窗：按模板出政府红头 / 企业 / 高校三种样式 -->
    <div v-if="showModal" class="ap-modal-mask" @click.self="showModal = false">
      <div class="ap-modal" :class="`is-${doc.style}`">
        <div class="ap-doc">
          <div class="ap-doc-head">
            <template v-if="doc.style === 'gov'">
              <p class="ap-doc-org">{{ doc.org }}</p>
              <p class="ap-doc-no">{{ docNo }}</p>
            </template>
            <template v-else-if="doc.style === 'company'">
              <div class="ap-doc-brand">
                <p class="ap-doc-org">{{ doc.org }}</p>
                <span class="ap-doc-pill">{{ doc.sub }}</span>
              </div>
            </template>
            <template v-else>
              <p class="ap-doc-org">{{ doc.org }}</p>
              <p class="ap-doc-sub">{{ doc.sub }}</p>
            </template>
          </div>

          <p class="ap-doc-title">《{{ runTitle }}》</p>
          <p class="ap-doc-body">
            经 <strong>{{ passedCount }}</strong> 级审批，流程总共用了
            <strong class="ap-doc-total">{{ formatDuration(totalHours) }}</strong> 审批完毕！
          </p>
          <p class="ap-doc-meta">
            共 {{ totalRanks }} 个环节 · 合计 {{ Math.round(totalHours) }} 小时 ≈ {{ workdays }} 个工作日（按 8 小时/日折算）<template v-if="rejectCount"> · 途中被打回 {{ rejectCount }} 次</template>
          </p>
          <p v-if="slowest" class="ap-doc-slow">
            最拖的一环：{{ slowest.rank }}{{ slowest.name }}，等了 {{ formatDuration(slowest.hours) }}{{ slowest.reason ? `（${slowest.reason}）` : '' }}
          </p>

          <div class="ap-doc-foot">
            <span class="ap-doc-date">{{ todayText }}</span>
            <span class="ap-seal"><i>★</i><em>{{ doc.sealTop }}</em><em>{{ doc.sealBottom }}</em></span>
          </div>
        </div>

        <div class="ap-modal-actions">
          <button class="btn" type="button" @click="showModal = false">查看全程</button>
          <button class="btn btn--primary" type="button" @click="restart">📮 再来一单</button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
// AI 公文审批模拟器：随机岗位梯队 + 随机等待时长，逐级请大模型写批复。
// 每环有小概率被打回 → 插入补正重报事件 → 同级自动二次报送；全部办结后按模板样式弹出办结单。
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { chatCompletion, extractJson } from '../../../lib/llm.js'
import { directChatCompletion, getStoredKey, setStoredKey } from '../../../lib/llmDirect.js'
import {
  TEMPLATES, RANDOM_TITLES, FALLBACK_COMMENTS, FALLBACK_REJECTS,
  makeNames, randomDurationHours, randomFixHours, reasonFor, formatDuration
} from '../data/templates.js'

const STORAGE_KEY = 'approval:form'
// 每环被打回的概率：首次 15%，第二次 8%，第三次起必过（保证流程能办结）
const REJECT_CHANCES = [0.15, 0.08]

// —— 设置表单（模板与环节数持久化，标题不存） ——
const phase = ref('setup')
const templateKey = ref('company')
const steps = ref(6)
const title = ref('')

try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
  if (TEMPLATES.some((t) => t.key === saved?.templateKey)) templateKey.value = saved.templateKey
  if (Number.isFinite(saved?.steps)) steps.value = saved.steps
} catch {
  // 本地没有或解析失败就用默认值
}

const template = computed(() => TEMPLATES.find((t) => t.key === templateKey.value) || TEMPLATES[0])
const maxSteps = computed(() => template.value.ranks.length)
const doc = computed(() => template.value.doc)

// 模板切换后环节数不能超过新模板的岗位数
watch(templateKey, () => {
  if (steps.value > maxSteps.value) steps.value = maxSteps.value
})
watch([templateKey, steps], () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ templateKey: templateKey.value, steps: steps.value }))
})

function randomizeTitle() {
  title.value = RANDOM_TITLES[Math.floor(Math.random() * RANDOM_TITLES.length)]
}

// —— AI 直连 Key（存本机浏览器，线上也能直连） ——
const hasKey = ref(!!getStoredKey())
const keyInput = ref('')
const showKeyModal = ref(false)

function openKeyModal() {
  keyInput.value = ''
  showKeyModal.value = true
}

function saveKey() {
  setStoredKey(keyInput.value)
  keyInput.value = ''
  hasKey.value = !!getStoredKey()
  showKeyModal.value = false
}

function clearKey() {
  setStoredKey('')
  hasKey.value = false
}

// —— 运行状态 ——
const runTitle = ref('')
const runTemplate = ref(TEMPLATES[0])
const rankPlan = ref([]) // [{ rank, name }]，每个环节一位审批人
const runEvents = ref([]) // 流事件：review（某环审批）| fix（被打回后的补正重报）
const totalRanks = ref(0)
const passedCount = ref(0)
const rejectCount = ref(0)
const docNo = ref('') // 政府红头文件的文号
const offline = ref(false) // AI 连续失败后整体切本地语料
const aiChannel = ref('') // 当前生效的 AI 通道：direct | proxy | local
const showModal = ref(false)
const listRef = ref(null)

let abort = null
let disposed = false
let evtId = 0
let titleWasRandom = false

const finished = computed(() => totalRanks.value > 0 && passedCount.value === totalRanks.value)
const elapsedHours = computed(() =>
  runEvents.value.reduce((sum, e) => (e.status === 'done' ? sum + e.hours : sum), 0)
)
const totalHours = computed(() => runEvents.value.reduce((sum, e) => sum + e.hours, 0))
const progressPercent = computed(() =>
  totalRanks.value ? `${Math.round((passedCount.value / totalRanks.value) * 100)}%` : '0%'
)
const workdays = computed(() => (totalHours.value / 8).toFixed(1))
const slowest = computed(() => {
  const reviews = runEvents.value.filter((e) => e.kind === 'review' && e.status === 'done')
  if (!reviews.length) return null
  return reviews.reduce((a, b) => (b.hours > a.hours ? b : a))
})
const todayText = computed(() => {
  const d = new Date()
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`
})
const channelLabel = computed(() => ({ direct: '直连 Key', proxy: '开发代理', local: '本地语料' })[aiChannel.value] || '')

function eventClass(ev) {
  if (ev.kind === 'fix') return 'is-fix'
  return ev.verdict === 'reject' ? 'is-reject' : ''
}

function startRun() {
  const t = template.value
  const count = Math.min(Math.max(steps.value, 3), t.ranks.length)
  titleWasRandom = !title.value.trim()
  runTitle.value = title.value.trim() || RANDOM_TITLES[Math.floor(Math.random() * RANDOM_TITLES.length)]
  runTemplate.value = t
  const names = makeNames(count)
  rankPlan.value = t.ranks.slice(0, count).map((rank, i) => ({ rank, name: names[i] }))
  runEvents.value = []
  totalRanks.value = count
  passedCount.value = 0
  rejectCount.value = 0
  docNo.value = `×政批〔${new Date().getFullYear()}〕${Math.floor(Math.random() * 180) + 1} 号`
  offline.value = false
  aiChannel.value = ''
  showModal.value = false
  phase.value = 'running'
  runLoop()
}

function cancelRun() {
  abort?.abort()
  phase.value = 'setup'
}

// 「再来一单」：回设置页；随机标题的那单换一个新标题
function restart() {
  showModal.value = false
  if (titleWasRandom) randomizeTitle()
  phase.value = 'setup'
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function pickLocal(arr) {
  return arr[Math.floor(Math.random() * arr.length)]
}

// 单级批复：结论（通过/退回）由代码按概率先定，AI 只负责措辞，输出 JSON
function buildPrompt(ev, said) {
  const prev = said.slice(-3).join('；')
  const reject = ev.verdict === 'reject'
  const system =
    '你扮演中文审批流程模拟游戏里的一位领导。只输出一个 JSON 对象：{"verdict":"pass","comment":"批复内容"}（verdict 按给定结论填 pass 或 reject）。' +
    (reject
      ? '本次结论已定为退回：comment 以「退回」开头，给一个具体理由（如材料不全、依据不足、需先行会签、经费超标、表述不规范），不超过 30 字。'
      : '本次结论已定为通过：comment 以态度词开头（如：同意 / 原则同意 / 拟同意，转下一环节 / 同意，按规办理 / 已阅），后接不超过 20 字的官腔理由，允许轻微幽默。') +
    '除 JSON 外不要输出任何文字。'
  const user = [
    `请示事项：《${runTitle.value}》。`,
    `当前是第 ${ev.rankIdx + 1}/${totalRanks.value} 环${ev.attempt > 0 ? `（第 ${ev.attempt + 1} 次报送）` : ''}，你的职位是「${ev.rank}」（签名：${ev.name}）。`,
    prev ? `前面环节的批复：${prev}。` : '你是第一个环节。',
    `这一环已等待 ${formatDuration(ev.hours)}${ev.reason ? `（原因：${ev.reason}）` : ''}。`,
    '请按给定结论给出你的批复 JSON。'
  ].join('')
  return { system, user }
}

// 从模型输出的 JSON 里取批复文本
function parseComment(raw) {
  const obj = extractJson(raw)
  const comment = typeof obj?.comment === 'string' ? obj.comment.trim() : ''
  if (!comment) throw new Error('批复为空')
  return comment
}

// 通道级联：存了 Key 先直连（本地/线上都可用），失败退开发代理；都失败由调用方切本地语料
async function requestComment(ev, said, signal) {
  const { system, user } = buildPrompt(ev, said)
  const opts = { system, user, temperature: 0.8, maxTokens: 150, json: true, signal }
  if (hasKey.value) {
    try {
      const comment = parseComment(await directChatCompletion(opts))
      aiChannel.value = 'direct'
      return comment
    } catch (e) {
      if (signal.aborted || disposed) throw e
      // 直连失败（网络/CORS/Key 失效）→ 落到代理
    }
  }
  const comment = parseComment(await chatCompletion(opts))
  aiChannel.value = 'proxy'
  return comment
}

async function scrollLast() {
  await nextTick()
  listRef.value?.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
}

async function runLoop() {
  abort = new AbortController()
  const signal = abort.signal
  let failStreak = 0
  const said = []
  const attemptByRank = new Array(totalRanks.value).fill(0)

  let rankIdx = 0
  while (rankIdx < totalRanks.value) {
    const plan = rankPlan.value[rankIdx]
    const attempt = attemptByRank[rankIdx]
    const hours = randomDurationHours()
    const chance = REJECT_CHANCES[attempt] ?? 0
    const ev = {
      id: ++evtId, kind: 'review', rankIdx, rank: plan.rank, name: plan.name, attempt,
      hours, reason: reasonFor(hours),
      verdict: Math.random() < chance ? 'reject' : 'pass',
      comment: '', local: false, status: 'active'
    }
    runEvents.value.push(ev)

    const suspense = sleep(700 + Math.random() * 600)
    let comment = ''
    let local = false
    if (offline.value) {
      local = true
    } else {
      try {
        comment = await requestComment(ev, said, signal)
        if (signal.aborted || disposed) return
        failStreak = 0
      } catch {
        if (signal.aborted || disposed) return
        failStreak += 1
        if (failStreak >= 2) offline.value = true
        local = true
      }
    }
    if (local) {
      comment = pickLocal(ev.verdict === 'reject' ? FALLBACK_REJECTS : FALLBACK_COMMENTS)
      aiChannel.value = 'local'
    }

    await suspense
    if (signal.aborted || disposed) return

    ev.comment = comment.slice(0, 80)
    ev.local = local
    ev.status = 'done'
    said.push(`${plan.rank}：${ev.comment}`)
    await scrollLast()

    if (ev.verdict === 'reject') {
      // 打回：插入补正重报事件，随后同级自动二次报送
      rejectCount.value += 1
      const fix = { id: ++evtId, kind: 'fix', hours: randomFixHours(), status: 'active' }
      runEvents.value.push(fix)
      await sleep(900 + Math.random() * 500)
      if (signal.aborted || disposed) return
      fix.status = 'done'
      await scrollLast()
      attemptByRank[rankIdx] += 1
      continue
    }
    passedCount.value += 1
    rankIdx += 1
  }

  await sleep(400)
  if (!signal.aborted && !disposed) showModal.value = true
}

// 从批复里取开头短语当「印章」文字
function stampOf(comment) {
  const head = (comment || '').split(/[，,。；：\s]/)[0] || ''
  return head.slice(0, 6)
}

onBeforeUnmount(() => {
  disposed = true
  abort?.abort()
})
</script>

<style scoped>
.ap-panel {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 28px clamp(18px, 4vw, 40px) 36px;
}

.ap-subtitle {
  color: var(--muted);
  margin: 6px 0 0;
}

/* —— 设置 —— */
.ap-setup {
  margin-top: 22px;
  display: grid;
  gap: 20px;
}

.ap-field {
  display: grid;
  gap: 10px;
}

.ap-label {
  font-weight: 700;
  margin: 0;
}

.ap-steps-num {
  color: var(--primary);
  margin-left: 8px;
}

.ap-templates {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
}

.ap-template {
  align-items: flex-start;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 14px;
  text-align: left;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.ap-template:hover {
  border-color: rgba(47, 111, 237, 0.45);
}

.ap-template.active {
  background: var(--primary-soft);
  border-color: var(--primary);
}

.ap-template-emoji {
  font-size: 20px;
}

.ap-template strong {
  font-size: 15px;
}

.ap-template small {
  color: var(--muted);
  font-size: 12px;
}

.ap-range-scale {
  color: var(--muted);
  display: flex;
  font-size: 12px;
  justify-content: space-between;
}

.ap-title-row {
  display: flex;
  gap: 10px;
}

.ap-title-row input {
  flex: 1;
}

.ap-start-row {
  align-items: center;
  display: flex;
  gap: 10px;
}

.ap-start {
  font-size: 16px;
  padding: 12px 28px;
}

/* AI Key 小按钮：已配置时高亮提示 */
.ap-key-btn {
  color: var(--muted);
  font-size: 13px;
}

.ap-key-btn.is-on {
  border-color: rgba(47, 111, 237, 0.45);
  color: var(--primary);
}

.ap-hint {
  color: var(--muted);
  font-size: 13px;
  margin: 0;
}

/* —— AI Key 迷你弹窗 —— */
.ap-key-modal {
  max-width: 420px;
}

.ap-key-title {
  margin: 0;
}

.ap-key-hint {
  color: var(--muted);
  font-size: 13px;
  margin: 10px 0 14px;
}

.ap-key-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
  margin-top: 14px;
}

/* —— 运行 —— */
.ap-run {
  margin-top: 22px;
  display: grid;
  gap: 16px;
}

.ap-run-head {
  align-items: center;
  display: flex;
  gap: 12px;
  justify-content: space-between;
}

.ap-run-title {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.ap-run-doc {
  font-size: 17px;
  font-weight: 800;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ap-run-title small {
  color: var(--muted);
}

.ap-run-actions {
  display: flex;
  flex-shrink: 0;
  gap: 8px;
}

.ap-progress {
  display: grid;
  gap: 6px;
}

.ap-bar {
  background: var(--surface-soft);
  border-radius: var(--radius-pill);
  height: 8px;
  overflow: hidden;
}

.ap-bar-fill {
  background: var(--primary);
  border-radius: var(--radius-pill);
  height: 100%;
  transition: width 0.4s ease;
}

.ap-progress-meta {
  color: var(--muted);
  display: flex;
  font-size: 13px;
  justify-content: space-between;
}

.ap-progress-meta strong {
  color: var(--text);
}

.ap-offline {
  background: var(--danger-soft);
  border-radius: var(--radius-sm);
  color: var(--danger);
  font-size: 13px;
  margin: 0;
  padding: 8px 12px;
}

.ap-flow {
  display: grid;
  gap: 10px;
  list-style: none;
  margin: 0;
  padding: 0;
}

.ap-step {
  align-items: flex-start;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  display: flex;
  gap: 14px;
  padding: 12px 16px;
  transition: border-color 0.2s ease, opacity 0.2s ease;
}

.ap-step.is-pending {
  opacity: 0.5;
}

.ap-step.is-active {
  border-color: var(--primary);
}

.ap-step.is-slow,
.ap-step.is-reject {
  background: rgba(212, 69, 47, 0.05);
}

.ap-step.is-fix {
  background: rgba(180, 83, 9, 0.05);
}

.ap-step-rank {
  align-items: center;
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 190px;
}

.ap-step-no {
  align-items: center;
  background: var(--surface-soft);
  border-radius: 50%;
  color: var(--muted);
  display: inline-flex;
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 700;
  height: 22px;
  justify-content: center;
  width: 22px;
}

.ap-step.is-active .ap-step-no,
.ap-step.is-done .ap-step-no {
  background: var(--primary);
  color: #fff;
}

.ap-step.is-reject.is-done .ap-step-no {
  background: var(--danger);
}

.ap-step-rank-name {
  font-weight: 800;
}

.ap-step-name {
  color: var(--muted);
  font-size: 13px;
}

.ap-retry-tag {
  border: 1px solid var(--danger);
  border-radius: var(--radius-pill);
  color: var(--danger);
  font-size: 11px;
  padding: 1px 8px;
}

.ap-step-body {
  align-items: flex-start;
  display: flex;
  flex: 1;
  gap: 12px;
  min-width: 0;
}

.ap-step-comment {
  margin: 0;
  overflow-wrap: anywhere;
}

.ap-step-time {
  color: var(--muted);
  flex-shrink: 0;
  font-size: 12px;
  margin: 2px 0 0 auto;
  text-align: right;
}

.ap-local-tag {
  border: 1px solid var(--line);
  border-radius: var(--radius-pill);
  color: var(--muted);
  font-size: 11px;
  margin-left: 6px;
  padding: 1px 7px;
}

.ap-step-waiting {
  color: var(--primary);
  margin: 0;
}

.ap-dots i {
  animation: ap-blink 1.2s infinite;
  font-style: normal;
}

.ap-dots i:nth-child(2) {
  animation-delay: 0.2s;
}

.ap-dots i:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes ap-blink {
  0%, 60%, 100% { opacity: 0.2; }
  30% { opacity: 1; }
}

.ap-step-idle {
  color: var(--muted);
  font-size: 13px;
  margin: 0;
}

/* 批复印章：取批复开头态度词，斜盖一枚 */
.ap-stamp {
  border: 2px solid var(--danger);
  border-radius: 6px;
  color: var(--danger);
  flex-shrink: 0;
  font-weight: 800;
  letter-spacing: 2px;
  padding: 2px 8px;
  transform: rotate(-6deg);
  white-space: nowrap;
}

.ap-stamp.is-reject {
  background: var(--danger-soft);
}

/* —— 办结单弹窗：三种模板版式 —— */
.ap-modal-mask {
  align-items: center;
  backdrop-filter: blur(2px);
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  inset: 0;
  justify-content: center;
  padding: 20px;
  position: fixed;
  z-index: 60;
}

.ap-modal {
  animation: ap-pop 0.25s ease;
  background: var(--surface);
  border-radius: var(--radius);
  box-shadow: var(--shadow-hover);
  max-width: 560px;
  padding: 18px;
  width: 100%;
}

.is-gov {
  --doc-accent: #c62828;
}

.is-company {
  --doc-accent: var(--primary);
}

.is-edu {
  --doc-accent: var(--accent);
}

@keyframes ap-pop {
  from {
    opacity: 0;
    transform: translateY(14px) scale(0.96);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.ap-doc {
  border: 1px solid var(--line);
  padding: 24px 26px 16px;
  text-align: center;
}

.is-gov .ap-doc {
  font-family: 'FangSong', 'STFangsong', 'SimSun', serif;
}

/* 版头：政府红头 / 企业横排蓝头 / 高校居中双线 */
.ap-doc-head {
  margin-bottom: 16px;
  padding-bottom: 12px;
}

.is-gov .ap-doc-head {
  border-bottom: 3px solid var(--doc-accent);
}

.ap-doc-org {
  font-size: 30px;
  font-weight: 900;
  letter-spacing: 6px;
  margin: 0;
}

.is-gov .ap-doc-org {
  color: var(--doc-accent);
  font-family: 'STZhongsong', 'SimSun', serif;
}

.ap-doc-no {
  color: var(--text);
  font-size: 13px;
  margin: 10px 0 0;
}

.is-company .ap-doc-head {
  border-bottom: 2px solid var(--doc-accent);
}

.is-company .ap-doc-brand {
  align-items: center;
  display: flex;
  gap: 12px;
  justify-content: space-between;
  text-align: left;
}

.is-company .ap-doc-org {
  font-size: 22px;
  letter-spacing: 2px;
}

.ap-doc-pill {
  background: var(--primary-soft);
  border-radius: var(--radius-pill);
  color: var(--primary);
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 700;
  padding: 4px 12px;
  white-space: nowrap;
}

.is-edu .ap-doc-head {
  border-bottom: 4px double var(--doc-accent);
}

.is-edu .ap-doc-org {
  color: var(--doc-accent);
  font-family: 'STZhongsong', 'SimSun', serif;
}

.ap-doc-sub {
  color: var(--doc-accent);
  font-size: 13px;
  letter-spacing: 4px;
  margin: 6px 0 0;
}

.ap-doc-title {
  font-size: 18px;
  font-weight: 900;
  margin: 4px 0 12px;
  overflow-wrap: anywhere;
}

.ap-doc-body {
  font-size: 15px;
  margin: 0;
}

.ap-doc-total {
  color: var(--doc-accent);
  font-size: 24px;
  padding: 0 2px;
}

.ap-doc-meta {
  color: var(--muted);
  font-size: 13px;
  margin: 12px 0 0;
}

.ap-doc-slow {
  color: var(--warm);
  font-size: 13px;
  margin: 8px 0 0;
}

/* 落款：日期 + 公章（压在日期上方） */
.ap-doc-foot {
  align-items: center;
  display: flex;
  gap: 16px;
  justify-content: flex-end;
  margin-top: 18px;
  min-height: 96px;
}

.ap-doc-date {
  color: var(--muted);
  font-size: 13px;
}

.ap-seal {
  align-items: center;
  border: 3px solid var(--doc-accent);
  border-radius: 50%;
  color: var(--doc-accent);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  height: 92px;
  justify-content: center;
  opacity: 0.9;
  transform: rotate(-12deg);
  width: 92px;
}

.is-company .ap-seal {
  border-radius: 10px;
  transform: rotate(-6deg);
}

.ap-seal i {
  font-size: 15px;
  font-style: normal;
  line-height: 1.2;
}

.ap-seal em {
  font-size: 11px;
  font-style: normal;
  font-weight: 800;
  letter-spacing: 2px;
}

.ap-modal-actions {
  display: flex;
  gap: 10px;
  justify-content: center;
  margin-top: 16px;
}

@media (max-width: 640px) {
  .ap-step {
    flex-direction: column;
    gap: 8px;
  }

  .ap-step-body {
    flex-direction: column-reverse;
    gap: 6px;
  }

  .ap-step-time {
    margin: 0;
    text-align: left;
  }

  .ap-stamp {
    align-self: flex-end;
  }

  .ap-doc {
    padding: 18px 14px 12px;
  }

  .ap-doc-org {
    font-size: 22px;
    letter-spacing: 3px;
  }

  .ap-doc-foot {
    min-height: 80px;
  }

  .ap-seal {
    height: 76px;
    width: 76px;
  }
}
</style>
