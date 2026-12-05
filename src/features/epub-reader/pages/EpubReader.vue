<template>
  <section class="epub-page" :class="{ 'is-reading': view === 'reader' }">
    <!-- 书架视图 -->
    <div v-if="view === 'shelf'" class="container shelf">
      <RouterLink to="/" class="back">← 返回主页</RouterLink>
      <header class="shelf-head">
        <p class="eyebrow">EPUB Reader</p>
        <h1>EPUB 阅读器</h1>
        <p class="shelf-sub">选择或拖入本地 .epub 文件，在浏览器里直接阅读。文件只在本页解析，不会上传。</p>
      </header>

      <label
        class="drop-zone"
        :class="{ 'is-dragover': dragging }"
        @dragover.prevent="dragging = true"
        @dragleave.prevent="dragging = false"
        @drop.prevent="onDrop"
      >
        <span class="drop-emoji">📖</span>
        <span class="drop-text">{{ dragging ? '松开即可打开' : '点击选择或拖入 EPUB 文件' }}</span>
        <span class="drop-hint">支持带目录、封面与样式的标准 EPUB，大文件首次解析稍慢</span>
        <input type="file" accept=".epub,application/epub+zip" @change="onPickFile">
      </label>

      <p v-if="error" class="form-error">⚠️ {{ error }}</p>
      <p v-else-if="opening" class="opening-hint">正在解析电子书……</p>

      <div v-if="history.length" class="history">
        <h2>阅读记录 <small>点击直接继续阅读，自动跳到上次的进度</small></h2>
        <ul>
          <li v-for="item in history" :key="item.key">
            <button class="history-main" type="button" title="继续阅读" @click="continueReading(item)">
              <p class="history-title">📕 {{ item.title || item.name || '未命名书籍' }}</p>
              <p class="history-meta">
                <span v-if="item.author">{{ item.author }} · </span>
                <template v-if="item.pct != null">读到 {{ Math.round(item.pct * 100) }}% · </template>
                {{ formatTime(item.ts) }}
              </p>
            </button>
            <button class="btn-text danger" type="button" @click.stop="removeRecord(item.key)">删除</button>
          </li>
        </ul>
      </div>
    </div>

    <!-- 阅读视图 -->
    <template v-else>
      <div class="reader-top">
        <RouterLink to="/" class="back">← 返回主页</RouterLink>
        <button class="btn-chip" type="button" @click="closeBook">书架</button>
        <span class="reader-book">{{ bookTitle }}</span>
        <span v-if="progressText" class="reader-progress">{{ progressText }}</span>
        <span class="reader-tools">
          <button class="btn-chip" type="button" title="缩小字号" @click="changeFont(-10)">A－</button>
          <span class="font-size-label">{{ fontSize }}%</span>
          <button class="btn-chip" type="button" title="放大字号" @click="changeFont(10)">A＋</button>
          <select v-model="theme" class="theme-select" title="主题">
            <option value="light">白</option>
            <option value="sepia">米黄</option>
            <option value="dark">暗</option>
          </select>
          <select v-model="readingMode" class="theme-select" title="阅读模式">
            <option value="paged">翻页</option>
            <option value="scroll">滚动</option>
          </select>
          <button class="btn-chip toc-btn" type="button" @click="tocPinned = !tocPinned">目录</button>
        </span>
      </div>

      <div class="reader-body" :class="`theme-${theme}`">
        <div ref="viewerEl" class="viewer" :class="{ 'is-scroll': readingMode === 'scroll' }"></div>

        <!-- 左缘感应带：悬停自动滑出目录（触屏设备不启用） -->
        <div v-if="!tocVisible" class="toc-edge" @mouseenter="tocHover = true"></div>

        <transition name="drawer">
          <aside
            v-if="tocVisible"
            class="toc-drawer"
            @mouseenter="cancelTocClose"
            @mouseleave="scheduleTocClose"
          >
            <div class="toc-head">
              <span>目录</span>
              <button class="btn-chip" type="button" @click="closeToc">收起</button>
            </div>
            <ul v-if="tocFlat.length" class="toc-list">
              <li
                v-for="item in tocFlat"
                :key="item.href"
                :style="{ paddingLeft: 12 + item.depth * 14 + 'px' }"
                :class="{ 'is-active': isActiveChapter(item.href) }"
              >
                <button type="button" @click="goChapter(item.href)">{{ item.label }}</button>
              </li>
            </ul>
            <p v-else class="toc-empty">这本书没有目录信息</p>
          </aside>
        </transition>

        <div v-if="readingMode === 'paged'" class="reader-foot">
          <button class="btn-page" type="button" :disabled="atStart" @click="prevPage">← 上一页</button>
          <span v-if="pageText" class="page-indicator" title="全书页码为按内容量的估算值">{{ pageText }}</span>
          <button class="btn-page" type="button" :disabled="atEnd" @click="nextPage">下一页 →</button>
        </div>
      </div>
    </template>

    <!-- 划选菜单（微信读书式：复制/高亮/划线/波浪线/写想法） -->
    <div
      v-if="selectMenu"
      class="anno-menu"
      :class="{ flip: selectMenu.flip }"
      :style="{ left: selectMenu.x + 'px', top: selectMenu.y + 'px' }"
    >
      <button type="button" @mousedown.prevent @click="onMenuAction('copy')">复制</button>
      <button type="button" @mousedown.prevent @click="onMenuAction('highlight')">高亮</button>
      <button type="button" @mousedown.prevent @click="onMenuAction('underline')">划线</button>
      <button type="button" @mousedown.prevent @click="onMenuAction('wavy')">波浪</button>
      <button type="button" class="anno-menu-note" @mousedown.prevent @click="onMenuAction('note')">写想法</button>
    </div>

    <!-- 想法/标注详情框 -->
    <div
      v-if="noteBox"
      class="anno-pop"
      :style="{ left: noteBox.x + 'px', top: noteBox.y + 'px' }"
      @mousedown.stop
    >
      <p class="anno-quote">{{ noteBox.text }}</p>
      <textarea
        ref="noteInputEl"
        v-model="noteBox.draft"
        rows="3"
        maxlength="500"
        placeholder="写想法…"
      ></textarea>
      <div class="anno-pop-actions">
        <button class="anno-del" type="button" @click="deleteAnnotation">删除</button>
        <button class="anno-save" type="button" @click="saveNote">保存</button>
      </div>
    </div>

    <div v-if="toast" class="toast">{{ toast }}</div>
  </section>
</template>

<script setup>
// 纯前端 EPUB 阅读器：epubjs 在浏览器里解压并渲染，文件不离开本地。
// 进度按书（identifier）记在 localStorage，重新打开同一本书自动续读。
// 划选标注（高亮/划线/波浪线/想法）用 span 包裹实现，按书持久化，翻页/重开后由
// rendered 钩子重放；波浪线依赖 CSS text-decoration wavy，因此不使用 epubjs 的 SVG marks。
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ePub, { EpubCFI } from 'epubjs'
import { decorateRange, undecorate, KIND_CLASS, ANNO_IGNORE_CLASS } from '../utils/decorate.js'
import { putBookBuffer, getBookBuffer, deleteBookBuffer } from '../utils/bookStore.js'

const HISTORY_KEY = 'epub-reader:history'
const SETTINGS_KEY = 'epub-reader:settings'
const ANNO_KEY = 'epub-reader:annotations'
const HISTORY_LIMIT = 20
const FONT_RANGE = [80, 200]

// iframe 里注入的标注样式（按 class），随主题规则一起下发
const ANNO_RULES = {
  [`.${KIND_CLASS.highlight}`]: {
    'background-color': 'rgba(255, 183, 3, 0.32)',
    'border-radius': '2px',
    'box-decoration-break': 'clone',
    '-webkit-box-decoration-break': 'clone'
  },
  [`.${KIND_CLASS.underline}`]: {
    'text-decoration': 'underline',
    'text-decoration-color': 'rgba(59, 130, 246, 0.8)',
    'text-decoration-thickness': '2px',
    'text-underline-offset': '3px',
    'text-decoration-skip-ink': 'none'
  },
  [`.${KIND_CLASS.wavy}`]: {
    'text-decoration': 'underline wavy',
    'text-decoration-color': 'rgba(239, 68, 68, 0.85)',
    'text-decoration-thickness': '1.5px',
    'text-underline-offset': '4px',
    'text-decoration-skip-ink': 'none'
  },
  [`.${KIND_CLASS.note}`]: {
    'background-color': 'rgba(59, 130, 246, 0.24)',
    'border-bottom': '2px solid rgba(59, 130, 246, 0.55)',
    'border-radius': '2px',
    'box-decoration-break': 'clone',
    '-webkit-box-decoration-break': 'clone'
  }
}

const view = ref('shelf')          // shelf | reader
const opening = ref(false)
const error = ref('')
const dragging = ref(false)

const book = ref(null)             // epubjs Book
const rendition = ref(null)
const bookTitle = ref('')
const viewerEl = ref(null)

const tocFlat = ref([])
const tocPinned = ref(false)       // 工具栏「目录」打开（固定显示）
const tocHover = ref(false)        // 左缘悬停打开（移开自动收起）
let tocCloseTimer = null
const tocVisible = computed(() => tocPinned.value || tocHover.value)
const currentHref = ref('')

const fontSize = ref(110)
const theme = ref('light')
const readingMode = ref('paged')   // paged=翻页 | scroll=滚动
const atStart = ref(false)
const atEnd = ref(false)
const pct = ref(null)
const chapterIndex = ref(0)
const chapterTotal = ref(0)
const pageText = ref('')           // 页码：全书页（locations 估算）或本章渲染页

const history = ref([])

// —— 划选标注状态 ——
const annotations = ref([])        // 当前书的标注列表
const selectMenu = ref(null)       // {cfiRange, text, contents, x, y, flip}
const noteBox = ref(null)          // {id, text, draft, x, y}
const noteInputEl = ref(null)
const toast = ref('')
let toastTimer = null
let annoStore = {}                 // bookKey -> 标注数组（localStorage 镜像）

let locationsReady = false
let savedCfi = null
let currentKey = null
let currentFileName = ''
let saveTimer = null
let lastWheelAt = 0

const progressText = computed(() => {
  const chapter = chapterTotal.value ? `章节 ${chapterIndex.value + 1}/${chapterTotal.value}` : ''
  const percent = pct.value != null ? `${Math.round(pct.value * 100)}%` : ''
  return [chapter, percent].filter(Boolean).join(' · ')
})

// ---------- 本地存储 ----------

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    const list = raw ? JSON.parse(raw) : []
    history.value = Array.isArray(list) ? list : []
  } catch {
    history.value = []
  }
}

function persistHistory(list) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, HISTORY_LIMIT)))
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return
    const s = JSON.parse(raw)
    if (Number.isFinite(s.fontSize)) fontSize.value = clampFont(s.fontSize)
    if (['light', 'sepia', 'dark'].includes(s.theme)) theme.value = s.theme
    if (['paged', 'scroll'].includes(s.readingMode)) readingMode.value = s.readingMode
  } catch { /* 忽略损坏的设置 */ }
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ fontSize: fontSize.value, theme: theme.value, readingMode: readingMode.value }))
}

function readAnnoStore() {
  try {
    const raw = localStorage.getItem(ANNO_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function persistAnnotations() {
  if (!currentKey) return
  annoStore[currentKey] = annotations.value
  try {
    localStorage.setItem(ANNO_KEY, JSON.stringify(annoStore))
  } catch { /* 容量满等异常时静默放弃 */ }
}

function upsertRecord(entry) {
  const rest = history.value.filter((item) => item.key !== entry.key)
  history.value = [entry, ...rest]
  persistHistory(history.value)
}

function removeRecord(key) {
  history.value = history.value.filter((item) => item.key !== key)
  persistHistory(history.value)
  // 连带清掉这本书的划选标注与内容缓存
  if (key in annoStore) {
    delete annoStore[key]
    try { localStorage.setItem(ANNO_KEY, JSON.stringify(annoStore)) } catch { /* 忽略 */ }
  }
  deleteBookBuffer(key)
  if (key === currentKey) currentKey = null
}

function formatTime(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function showToast(message) {
  toast.value = message
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = '' }, 1800)
}

// ---------- 打开 / 关闭书籍 ----------

function onPickFile(event) {
  const file = event.target.files && event.target.files[0]
  event.target.value = '' // 允许重复选择同一文件
  if (file) openFile(file)
}

function onDrop(event) {
  dragging.value = false
  const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0]
  if (file) openFile(file)
}

async function openFile(file) {
  if (opening.value) return
  error.value = ''
  opening.value = true
  try {
    if (!/\.epub$/i.test(file.name) && file.type && file.type !== 'application/epub+zip') {
      throw new Error('请选择 .epub 格式的电子书文件')
    }
    const buffer = await file.arrayBuffer()
    const opened = ePub(buffer)
    await opened.ready // 解析容器与 OPF，损坏文件在这里拒绝
    await closeBook()
    currentFileName = file.name
    await mountBook(opened)
    if (currentKey) putBookBuffer(currentKey, buffer) // 缓存内容供阅读记录一键续读
  } catch (err) {
    console.warn('[epub-reader] 打开失败:', err)
    error.value = '这本书解析失败了：请确认是完整未加密的 EPUB 文件'
  } finally {
    opening.value = false
  }
}

// 点阅读记录：从 IndexedDB 取回书籍内容直接续读
async function continueReading(item) {
  if (opening.value) return
  const buf = await getBookBuffer(item.key)
  if (!buf) {
    showToast('本地没有这本书的缓存了，请重新选择文件打开')
    return
  }
  error.value = ''
  opening.value = true
  try {
    const opened = ePub(buf)
    await opened.ready
    await closeBook()
    currentFileName = item.name || item.title || 'book.epub'
    await mountBook(opened)
  } catch {
    showToast('这本书的缓存读取出错了，请重新选择文件打开')
  } finally {
    opening.value = false
  }
}

async function mountBook(opened) {
  book.value = opened
  view.value = 'reader'
  await nextTick() // 等 reader 视图的容器挂出来

  const meta = opened.packaging && opened.packaging.metadata ? opened.packaging.metadata : {}
  bookTitle.value = meta.title || currentFileName
  const keySource = meta.identifier || `${meta.title || ''}|${meta.creator || ''}`
  currentKey = keySource ? String(keySource) : `file:${currentFileName}`
  const saved = history.value.find((item) => item.key === currentKey)
  savedCfi = saved && saved.cfi ? saved.cfi : null
  locationsReady = false
  pct.value = saved && saved.pct != null ? saved.pct : null
  chapterIndex.value = 0
  chapterTotal.value = 0
  pageText.value = ''
  annoStore = readAnnoStore()
  annotations.value = Array.isArray(annoStore[currentKey]) ? annoStore[currentKey] : []

  const nav = await opened.loaded.navigation
  window.__steps = (window.__steps || [])
  window.__steps.push('nav-ok')
  tocFlat.value = flattenToc(nav && nav.toc ? nav.toc : [])

  const renditionInstance = opened.renderTo(viewerEl.value, {
    width: '100%',
    height: '100%',
    ...renditionFlowSettings()
  })
  window.__steps.push('renderTo-ok')
  rendition.value = renditionInstance
  wireRendition(renditionInstance)

  // 容器边缘（非 iframe 区域）也响应滚轮
  viewerEl.value.addEventListener('wheel', handleWheelEvent, { passive: true })

  try {
    if (savedCfi) await renditionInstance.display(savedCfi)
    else await renditionInstance.display()
    window.__steps.push('display-ok')
  } catch (err) {
    window.__steps.push('display-err:' + (err && err.message))
    await renditionInstance.display() // 进度点失效时从头打开
    savedCfi = null
  }

  // 后台生成全文定位点（约 600 字/点，接近单页模式每页字数），用于全书页码与百分比
  opened.locations.generate(600).then(() => {
    locationsReady = true
    const loc = renditionInstance.currentLocation()
    if (loc && loc.start) updateProgress(loc)
  }).catch(() => { /* 生成失败时仅显示章节进度 */ })
}

async function closeBook() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
  if (tocCloseTimer) { clearTimeout(tocCloseTimer); tocCloseTimer = null }
  if (containerScrollTimer) { clearTimeout(containerScrollTimer); containerScrollTimer = null }
  const renditionInstance = rendition.value
  const opened = book.value
  rendition.value = null
  book.value = null
  view.value = 'shelf'
  closeToc()
  savedCfi = null
  currentKey = null
  annotations.value = []
  selectMenu.value = null
  noteBox.value = null
  if (renditionInstance) {
    try { renditionInstance.destroy() } catch { /* 忽略 */ }
  }
  if (opened) {
    try { opened.destroy() } catch { /* 忽略 */ }
  }
}

function flattenToc(toc, depth = 0) {
  const out = []
  for (const item of toc) {
    if (!item) continue
    const children = item.subitems && item.subitems.length ? flattenToc(item.subitems, depth + 1) : []
    if (item.href) {
      out.push({ label: (item.label || '').trim() || '未命名章节', href: item.href, depth })
    } else if (children.length) {
      // 卷/分组标题没有独立链接（如「卷一」是 span）：跳到它的第一篇，子项继续展开。
      // 注意 children 必须在 href 判断之外递归，否则整卷文章会被丢弃。
      const first = children.find((x) => x.href)
      if (first) out.push({ label: (item.label || '').trim() || '未命名分组', href: first.href, depth })
    }
    out.push(...children)
  }
  return out
}

// ---------- 阅读交互 ----------

function onRelocated(location) {
  if (!location || !location.start) return
  atStart.value = location.start.index <= 0
  atEnd.value = location.end && book.value ? location.end.index >= spineTotal() - 1 && location.end.displayed && location.end.displayed.page >= location.end.displayed.total : false
  currentHref.value = location.start.href || ''
  updateProgress(location)
  scheduleSave(location)
  // 翻页后收起划选菜单与想法框
  selectMenu.value = null
  noteBox.value = null
}

function spineTotal() {
  const spine = book.value && book.value.spine
  if (!spine) return 0
  if (Array.isArray(spine.spineItems)) return spine.spineItems.length
  if (Array.isArray(spine.spine)) return spine.spine.length
  return 0
}

function updateProgress(location) {
  const total = spineTotal()
  chapterTotal.value = total
  chapterIndex.value = total ? Math.min(location.start.index, total - 1) : 0
  if (locationsReady) {
    const value = book.value.locations.percentageFromCfi(location.start.cfi)
    if (Number.isFinite(value)) pct.value = value
  }
  // 页码（翻页模式）：优先全书页（locations 定位点估算），未生成完时用本章真实渲染页兜底
  const displayed = location.start.displayed
  if (readingMode.value === 'paged') {
    if (locationsReady && book.value.locations && book.value.locations.total > 0) {
      const loc = book.value.locations.locationFromCfi(location.start.cfi)
      if (Number.isFinite(loc)) pageText.value = `${loc + 1} / ${book.value.locations.total + 1}`
      else if (displayed && displayed.total) pageText.value = `${displayed.page} / ${displayed.total}`
    } else if (displayed && displayed.total) {
      pageText.value = `${displayed.page} / ${displayed.total}`
    }
  }
}

function scheduleSave(location) {
  if (!currentKey) return
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    upsertRecord({
      key: currentKey,
      name: currentFileName,
      title: bookTitle.value,
      author: (book.value && book.value.packaging && book.value.packaging.metadata && book.value.packaging.metadata.creator) || '',
      cfi: location.start.cfi,
      pct: pct.value,
      ts: Date.now()
    })
  }, 500)
}

function nextPage() { if (rendition.value) rendition.value.next() }
function prevPage() { if (rendition.value) rendition.value.prev() }

function onKeydown(event) {
  handleKey(event)
}

function handleKey(event) {
  if (view.value !== 'reader') return
  if (readingMode.value === 'scroll') return // 滚动模式使用原生滚动与系统快捷键
  // Shift+方向键 / Ctrl 系列是选区与系统快捷键，不拦截
  if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
  if (event.key === 'ArrowRight' || event.key === 'PageDown') { event.preventDefault(); nextPage() }
  else if (event.key === 'ArrowLeft' || event.key === 'PageUp') { event.preventDefault(); prevPage() }
}

// 鼠标滚轮翻页：在 iframe 文档与容器上都会触发；节流防止惯性连翻
function handleWheelEvent(event) {
  if (view.value !== 'reader') return
  if (readingMode.value === 'scroll') return // 滚动模式交给原生滚动
  const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX
  if (Math.abs(delta) < 20) return
  const now = Date.now()
  if (now - lastWheelAt < 350) return
  lastWheelAt = now
  if (delta > 0) nextPage()
  else prevPage()
}

// ---------- 目录（按钮固定开 + 左缘悬停自动开） ----------

function closeToc() {
  tocPinned.value = false
  tocHover.value = false
  if (tocCloseTimer) { clearTimeout(tocCloseTimer); tocCloseTimer = null }
}

// 悬停打开的目录：鼠标移开抽屉后延迟收起；按钮固定打开的不受影响
function scheduleTocClose() {
  if (tocPinned.value) return
  cancelTocClose()
  tocCloseTimer = setTimeout(() => { tocHover.value = false }, 500)
}

function cancelTocClose() {
  if (tocCloseTimer) { clearTimeout(tocCloseTimer); tocCloseTimer = null }
}

function goChapter(href) {
  if (!rendition.value) return
  closeToc()
  const target = href.split('#')[0] // 章节锚点失效时退回整章开头
  rendition.value.display(target).catch(() => rendition.value.display(href))
}

function isActiveChapter(href) {
  if (!currentHref.value) return false
  return currentHref.value.split('#')[0] === href.split('#')[0]
}

function clampFont(size) {
  return Math.min(FONT_RANGE[1], Math.max(FONT_RANGE[0], Math.round(size / 10) * 10))
}

function changeFont(delta) {
  fontSize.value = clampFont(fontSize.value + delta)
}

function applyFontSize() {
  if (rendition.value) rendition.value.themes.fontSize(`${fontSize.value}%`)
}

function applyTheme() {
  if (!rendition.value) return
  rendition.value.themes.default(ANNO_RULES) // 标注样式与主题无关，每次都注入
  rendition.value.themes.register('reader-light', { body: { color: '#1f2937 !important', background: 'transparent !important' } })
  rendition.value.themes.register('reader-sepia', { body: { color: '#4a3f2f !important', background: 'transparent !important' } })
  rendition.value.themes.register('reader-dark', { body: { color: '#cdd3dd !important', background: 'transparent !important' } })
  rendition.value.themes.select(`reader-${theme.value}`)
}

// 阅读模式 → rendition 配置：翻页=书页双面对页（窄窗口自动退单页）；滚动=连续滚动流
// 容器限宽 1200px：epub.js 按 floor(width/12) 自动生成书缝 gap，宽度取 12 的倍数可让
// 列宽/间隙整除，避免 spread 模式列计数错位导致末页翻不到
function renditionFlowSettings() {
  return readingMode.value === 'scroll'
    ? { flow: 'scrolled', manager: 'continuous' }
    : { flow: 'paginated', spread: 'auto', width: '100%', height: '100%' }
}

function wireRendition(instance) {
  applyTheme()
  applyFontSize()
  instance.on('relocated', onRelocated)
  instance.on('keydown', onKeydown)
  instance.on('selected', onSelected)
  instance.on('rendered', onRendered)
  // 滚动模式：容器滚动事件不经过 rendition 队列，主动监听以及时更新进度与续读位置
  if (readingMode.value === 'scroll' && viewerEl.value) {
    const container = viewerEl.value.querySelector('.epub-container')
    if (container) container.addEventListener('scroll', onContainerScroll, { passive: true })
  }
}

let containerScrollTimer = null

function onContainerScroll() {
  if (readingMode.value !== 'scroll' || !rendition.value) return
  if (containerScrollTimer) return
  containerScrollTimer = setTimeout(() => {
    containerScrollTimer = null
    try {
      const loc = rendition.value.currentLocation()
      if (loc && loc.start && loc.end) onRelocated(loc)
    } catch { /* 忽略 */ }
  }, 300)
}

// 切换阅读模式：销毁当前 rendition 按新模式重建，回到原位置（标注由 rendered 钩子自动重放）
async function rebuildRendition() {
  const opened = book.value
  if (!opened || !rendition.value) return
  const loc = rendition.value.currentLocation()
  const cfi = loc && loc.start ? loc.start.cfi : null
  try { rendition.value.destroy() } catch { /* 忽略 */ }
  rendition.value = null
  selectMenu.value = null
  noteBox.value = null
  await nextTick()
  const instance = opened.renderTo(viewerEl.value, {
    width: '100%',
    height: '100%',
    ...renditionFlowSettings()
  })
  rendition.value = instance
  wireRendition(instance)
  try {
    if (cfi) await instance.display(cfi)
    else await instance.display()
  } catch { /* 位置失效时从头显示 */ }
}

watch(readingMode, () => { saveSettings(); rebuildRendition() })
watch(fontSize, () => { applyFontSize(); saveSettings() })
watch(theme, () => { applyTheme(); saveSettings() })

// ---------- 划选标注（微信读书式） ----------

// 每个章节视图渲染完成：绑滚轮/点击/选区监听 + 重放本书标注
function onRendered(section, view) {
  const doc = view && view.document
  if (!doc) return
  try { doc.addEventListener('wheel', handleWheelEvent, { passive: true }) } catch { /* 忽略 */ }
  try { doc.addEventListener('click', (e) => handleViewerClick(e, view)) } catch { /* 忽略 */ }
  try { doc.addEventListener('selectionchange', () => handleSelectionChange(view), { passive: true }) } catch { /* 忽略 */ }
  applyAnnotationsToView(view)
}

function eachView(fn) {
  if (!rendition.value || !rendition.value.views) return
  let views = []
  try { views = rendition.value.views() } catch { views = [] }
  views.forEach((v) => { try { fn(v) } catch { /* 忽略单视图失败 */ } })
}

function findViewBySpine(spinePos) {
  let target = null
  eachView((v) => { if (!target && v.index === spinePos) target = v })
  return target
}

// 把本书所有属于该章节的标注重放到视图上。
// 先全部解析成 Range 再统一包裹：Range 会随 DOM 插入自动平移，不会互相偏移。
function applyAnnotationsToView(view) {
  const doc = view.document
  if (!doc || !view.contents || !annotations.value.length) return
  const resolved = []
  for (const anno of annotations.value) {
    try {
      if (new EpubCFI(anno.cfi).spinePos !== view.index) continue
      const range = view.contents.range(anno.cfi, ANNO_IGNORE_CLASS)
      if (range && !range.collapsed) resolved.push({ anno, range })
    } catch { /* CFI 失效（章节外/书变动），跳过 */ }
  }
  for (const { anno, range } of resolved) {
    try { decorateRange(doc, range, anno.id, KIND_CLASS[anno.kind] || KIND_CLASS.highlight) } catch { /* 忽略 */ }
  }
}

function applyOneToView(view, anno) {
  if (!view || !view.contents) return
  try {
    const range = view.contents.range(anno.cfi, ANNO_IGNORE_CLASS)
    if (range && !range.collapsed) decorateRange(view.document, range, anno.id, KIND_CLASS[anno.kind] || KIND_CLASS.highlight)
  } catch { /* 忽略 */ }
}

function addAnnotation(kind, cfiRange, text) {
  const anno = {
    id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    cfi: cfiRange,
    kind,
    note: '',
    text,
    ts: Date.now()
  }
  annotations.value.push(anno)
  persistAnnotations()
  const target = findViewBySpine(new EpubCFI(cfiRange).spinePos)
  applyOneToView(target, anno)
  return anno
}

// 在 iframe 里点中标注 span：弹出详情/想法框
function handleViewerClick(event, view) {
  const el = event.target && event.target.closest ? event.target.closest('[data-epubx-id]') : null
  if (!el) {
    noteBox.value = null
    return
  }
  const id = el.getAttribute('data-epubx-id')
  const anno = annotations.value.find((a) => a.id === id)
  if (!anno) return
  const rect = el.getBoundingClientRect()
  const frameRect = view.iframe.getBoundingClientRect()
  selectMenu.value = null
  noteBox.value = {
    id,
    text: anno.text,
    draft: anno.note || '',
    x: clampMenuX(frameRect.left + rect.left + rect.width / 2),
    y: frameRect.top + rect.bottom
  }
}

// 选区塌陷时收起划选菜单（想法框保留，避免打字时被打断）
function handleSelectionChange(view) {
  if (!selectMenu.value) return
  try {
    const selection = view.contents.window.getSelection()
    if (!selection || selection.isCollapsed) selectMenu.value = null
  } catch { /* 忽略 */ }
}

function onSelected(_cfiRange, contents) {
  try {
    const selection = contents.window.getSelection()
    if (!selection || selection.rangeCount === 0) return
    const text = selection.toString()
    if (!text || !text.trim()) return
    const domRange = selection.getRangeAt(0)
    if (domRange.collapsed) return
    // epub.js 内部生成 CFI 时不知道我们的标注 class，含标注的段落里会与解析口径错位
    // （菜单不出现或标注落错位置），这里改用 ignoreClass 自行生成，保证生成/解析一致。
    const cfiRange = new EpubCFI(domRange, contents.cfiBase, ANNO_IGNORE_CLASS).toString()
    const rect = domRange.getBoundingClientRect()
    const frameRect = contents.window.frameElement.getBoundingClientRect()
    noteBox.value = null
    selectMenu.value = {
      cfiRange,
      text,
      contents,
      x: clampMenuX(frameRect.left + rect.left + rect.width / 2),
      y: frameRect.top + rect.top,
      flip: frameRect.top + rect.top < 110 // 离工具栏太近时菜单改到选区下方
    }
  } catch {
    selectMenu.value = null
  }
}

function clampMenuX(x) {
  return Math.min(Math.max(x, 130), window.innerWidth - 130)
}

function clearSelection(contents) {
  try { contents.window.getSelection().removeAllRanges() } catch { /* 忽略 */ }
}

async function onMenuAction(action) {
  const menu = selectMenu.value
  if (!menu) return
  const { cfiRange, text, contents } = menu
  selectMenu.value = null
  clearSelection(contents)

  if (action === 'copy') {
    await copyText(text)
    return
  }
  // 同一位置同一种标注只留一份，避免叠加导致视觉与删除混乱
  if (annotations.value.some((a) => a.cfi === cfiRange && a.kind === action)) {
    showToast('这个位置已有同样的标注')
    return
  }
  if (action === 'note') {
    const anno = addAnnotation('note', cfiRange, text)
    // 打开想法输入框，定位到刚生成的标注下方
    const target = findViewBySpine(new EpubCFI(cfiRange).spinePos)
    if (target && target.document) {
      const el = target.document.querySelector(`[data-epubx-id="${anno.id}"]`)
      if (el) {
        const rect = el.getBoundingClientRect()
        const frameRect = target.iframe.getBoundingClientRect()
        noteBox.value = {
          id: anno.id,
          text: anno.text,
          draft: '',
          x: clampMenuX(frameRect.left + rect.left + rect.width / 2),
          y: frameRect.top + rect.bottom
        }
        return
      }
    }
    showToast('已添加想法标注')
    return
  }
  addAnnotation(action, cfiRange, text)
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    showToast('已复制选中内容')
  } catch {
    // 剪贴板 API 不可用时退回 execCommand
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    try {
      document.execCommand('copy')
      showToast('已复制选中内容')
    } catch {
      showToast('复制失败，请手动选择复制')
    }
    ta.remove()
  }
}

function saveNote() {
  const box = noteBox.value
  if (!box) return
  const anno = annotations.value.find((a) => a.id === box.id)
  if (!anno) { noteBox.value = null; return }
  anno.note = box.draft.trim()
  persistAnnotations()
  noteBox.value = null
  showToast(anno.note ? '想法已保存' : '已清除想法')
}

function deleteAnnotation() {
  const box = noteBox.value
  if (!box) return
  annotations.value = annotations.value.filter((a) => a.id !== box.id)
  persistAnnotations()
  eachView((v) => undecorate(v.document, box.id))
  noteBox.value = null
  showToast('已删除标注')
}

// 点父页面空白处收起菜单/想法框（iframe 内点击由 selectionchange/委托 click 处理）
function handleOutsideMouseDown(event) {
  const t = event.target
  if (t && t.closest && (t.closest('.anno-menu') || t.closest('.anno-pop'))) return
  selectMenu.value = null
  noteBox.value = null
}

watch(noteBox, (value) => {
  if (!value) return
  nextTick(() => { if (noteInputEl.value) noteInputEl.value.focus() })
})

onMounted(() => {
  loadHistory()
  loadSettings()
  window.addEventListener('keydown', handleKey)
  document.addEventListener('mousedown', handleOutsideMouseDown)
})

onBeforeUnmount(async () => {
  window.removeEventListener('keydown', handleKey)
  document.removeEventListener('mousedown', handleOutsideMouseDown)
  if (toastTimer) clearTimeout(toastTimer)
  if (tocCloseTimer) clearTimeout(tocCloseTimer)
  await closeBook()
})
</script>

<style scoped>
.epub-page {
  min-height: 100vh;
  padding: 24px 20px 40px;
  box-sizing: border-box;
}
.epub-page.is-reading {
  /* 阅读时全屏接管：站点页头是 sticky z-index:20，这里盖过它，保证工具栏+正文+翻页条正好一屏 */
  display: flex;
  flex-direction: column;
  position: fixed;
  inset: 0;
  z-index: 40;
  background: var(--bg);
  padding: 12px 16px 0;
  overflow: hidden;
}

/* ---------- 书架 ---------- */
.shelf {
  max-width: 720px;
  margin: 0 auto;
}
.shelf-head {
  margin: 14px 0 20px;
}
.eyebrow {
  margin: 0;
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
}
.shelf-head h1 {
  margin: 4px 0 6px;
  font-size: 1.7rem;
}
.shelf-sub {
  margin: 0;
  color: var(--muted);
}
.drop-zone {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 44px 20px;
  border: 2px dashed var(--border, #d4d9e0);
  border-radius: var(--radius, 12px);
  background: var(--surface, #fff);
  cursor: pointer;
  text-align: center;
  transition: border-color 0.15s, background 0.15s;
}
.drop-zone:hover,
.drop-zone.is-dragover {
  border-color: var(--primary, #2f6fed);
  background: var(--primary-soft, rgba(47, 111, 237, 0.1));
}
.drop-emoji {
  font-size: 2.2rem;
}
.drop-text {
  font-size: 1.05rem;
  font-weight: 700;
}
.drop-hint {
  font-size: 0.85rem;
  color: var(--muted);
}
.drop-zone input {
  display: none;
}
.form-error {
  margin: 14px 0 0;
  color: #c62828;
  font-weight: 600;
}
.opening-hint {
  margin: 14px 0 0;
  color: var(--muted);
}
.history {
  margin-top: 28px;
}
.history h2 {
  margin: 0 0 10px;
  font-size: 1.1rem;
}
.history h2 small {
  font-size: 0.82rem;
  font-weight: 400;
  color: var(--muted);
}
.history ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.history li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  background: var(--surface, #fff);
  border-radius: var(--radius-sm, 8px);
  transition: background 0.15s;
}
.history li:hover {
  background: var(--surface-soft, #eef2f7);
}
.history-main {
  flex: 1;
  display: block;
  text-align: left;
  border: none;
  background: none;
  color: inherit;
  cursor: pointer;
  padding: 0;
  font-family: inherit;
}
.history-title {
  margin: 0;
  font-weight: 600;
}
.history-meta {
  margin: 2px 0 0;
  font-size: 0.85rem;
  color: var(--muted);
}
.btn-text {
  border: none;
  background: none;
  cursor: pointer;
  font-size: 0.88rem;
  padding: 4px 6px;
}
.btn-text.danger {
  color: #c62828;
}
.btn-text.danger:hover {
  text-decoration: underline;
}

/* ---------- 阅读视图 ---------- */
.reader-top {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding-bottom: 10px;
}
.reader-book {
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.reader-progress {
  color: var(--muted);
  font-size: 0.88rem;
  white-space: nowrap;
}
.reader-tools {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  flex-shrink: 0;
}
.btn-chip {
  border: 1px solid var(--border, #d4d9e0);
  background: var(--surface, #fff);
  color: inherit;
  border-radius: var(--radius-pill, 999px);
  padding: 3px 12px;
  font-size: 0.88rem;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
.btn-chip:hover {
  color: var(--primary, #2f6fed);
  border-color: var(--primary, #2f6fed);
}
.font-size-label {
  font-size: 0.82rem;
  color: var(--muted);
  min-width: 40px;
  text-align: center;
}
.theme-select {
  border: 1px solid var(--border, #d4d9e0);
  border-radius: var(--radius-pill, 999px);
  background: var(--surface, #fff);
  color: inherit;
  padding: 3px 8px;
  font-size: 0.88rem;
  cursor: pointer;
  white-space: nowrap;
}

.reader-body {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border-radius: var(--radius, 12px);
  overflow: hidden;
  border: 1px solid var(--border, #d4d9e0);
  transition: background 0.2s;
}
.reader-body.theme-light { background: #ffffff; }
.reader-body.theme-sepia { background: #f4ecd8; }
.reader-body.theme-dark { background: #1e2126; }
.viewer {
  flex: 1;
  min-height: 0;
  /* 翻页=双面对页：限宽 1200（12 的倍数，epub.js 书缝 gap 整除），两栏各约 550px；
     滚动=单栏限宽易读 */
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
}
.viewer.is-scroll {
  max-width: 760px;
}

/* 目录抽屉 */
/* 左缘感应带：悬停自动滑出目录；触屏设备（hover:none）不启用 */
.toc-edge {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 22px;
  z-index: 4;
}
@media (hover: none) {
  .toc-edge {
    display: none;
  }
}
.toc-drawer {
  position: absolute;
  top: 0;
  left: 0;
  bottom: 0;
  width: min(320px, 80%);
  background: var(--surface, #fff);
  border-right: 1px solid var(--border, #d4d9e0);
  box-shadow: 4px 0 16px rgba(0, 0, 0, 0.12);
  display: flex;
  flex-direction: column;
  z-index: 5;
}
.toc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  font-weight: 700;
  border-bottom: 1px solid var(--border, #d4d9e0);
}
.toc-list {
  list-style: none;
  margin: 0;
  padding: 8px 0;
  overflow-y: auto;
  flex: 1;
}
.toc-list li button {
  display: block;
  width: 100%;
  text-align: left;
  border: none;
  background: none;
  color: inherit;
  cursor: pointer;
  padding: 8px 12px 8px 12px;
  font-size: 0.92rem;
  line-height: 1.4;
  white-space: normal;
  word-break: break-all;
}
.toc-list li button:hover {
  background: var(--primary-soft, rgba(47, 111, 237, 0.1));
  color: var(--primary, #2f6fed);
}
.toc-list li.is-active button {
  color: var(--primary, #2f6fed);
  font-weight: 700;
}
.toc-empty {
  padding: 16px;
  color: var(--muted);
}
.drawer-enter-active,
.drawer-leave-active {
  transition: transform 0.2s ease, opacity 0.2s ease;
}
.drawer-enter-from,
.drawer-leave-to {
  transform: translateX(-24px);
  opacity: 0;
}

/* 底部翻页条 */
.reader-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 0;
}
.page-indicator {
  color: var(--muted);
  font-size: 0.85rem;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.btn-page {
  border: 1px solid var(--border, #d4d9e0);
  background: var(--surface, #fff);
  color: inherit;
  border-radius: var(--radius-sm, 8px);
  padding: 7px 18px;
  font-size: 0.92rem;
  cursor: pointer;
}
.btn-page:hover:not(:disabled) {
  color: var(--primary, #2f6fed);
  border-color: var(--primary, #2f6fed);
}
.btn-page:disabled {
  opacity: 0.4;
  cursor: default;
}

/* ---------- 划选菜单 / 想法框 / 提示 ---------- */
.anno-menu {
  position: fixed;
  transform: translate(-50%, calc(-100% - 10px));
  display: flex;
  gap: 2px;
  padding: 4px;
  background: #23272f;
  border-radius: 8px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.28);
  z-index: 30;
}
.anno-menu.flip {
  transform: translate(-50%, 14px);
}
.anno-menu button {
  border: none;
  background: none;
  color: #e8eaed;
  font-size: 13px;
  padding: 6px 10px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
}
.anno-menu button:hover {
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
}
.anno-menu .anno-menu-note {
  color: #8ab4ff;
}
.anno-pop {
  position: fixed;
  transform: translateX(-50%);
  width: 280px;
  background: var(--surface, #fff);
  border: 1px solid var(--border, #e3e7ee);
  border-radius: 10px;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
  padding: 10px 12px;
  z-index: 30;
}
.anno-quote {
  margin: 0 0 8px;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.anno-pop textarea {
  width: 100%;
  box-sizing: border-box;
  resize: none;
  border: 1px solid var(--border, #d4d9e0);
  border-radius: 6px;
  padding: 6px 8px;
  font-size: 13px;
  font-family: inherit;
  line-height: 1.5;
  color: inherit;
  background: transparent;
}
.anno-pop-actions {
  display: flex;
  justify-content: space-between;
  margin-top: 8px;
}
.anno-del {
  border: none;
  background: none;
  color: #c62828;
  font-size: 13px;
  padding: 4px 8px;
  cursor: pointer;
}
.anno-del:hover {
  text-decoration: underline;
}
.anno-save {
  border: none;
  background: var(--primary, #2f6fed);
  color: #fff;
  font-size: 13px;
  padding: 5px 14px;
  border-radius: 6px;
  cursor: pointer;
}
.toast {
  position: fixed;
  left: 50%;
  bottom: 72px;
  transform: translateX(-50%);
  background: #23272f;
  color: #fff;
  font-size: 13px;
  padding: 8px 16px;
  border-radius: 999px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
  z-index: 40;
}

@media (max-width: 640px) {
  .epub-page.is-reading {
    padding: 10px 10px 0;
  }
  .reader-book {
    max-width: 40vw;
  }
  .reader-progress {
    display: none;
  }
}
</style>
