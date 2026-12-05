// 大模型直连客户端：浏览器用用户自存的 DeepSeek Key 直接调用官方接口，
// 让 AI 能力在无代理的生产环境（GitHub Pages）同样可用。
// Key 只保存在浏览器 localStorage（key: llm:deepseek-key），绝不进代码仓库与构建产物；
// 各 feature 复用本模块与同一个 storage key（参考 approval、biography 的「🔑 AI Key」按钮）。
const KEY_STORAGE = 'llm:deepseek-key'
const DIRECT_ENDPOINT = 'https://api.deepseek.com/v1/chat/completions'
// 与 vite.config.js 里 DeepSeek 分支保持一致的模型名
const DIRECT_MODEL = 'deepseek-v4-flash'

export function getStoredKey() {
  return (localStorage.getItem(KEY_STORAGE) || '').trim()
}

export function setStoredKey(key) {
  const trimmed = (key || '').trim()
  if (trimmed) localStorage.setItem(KEY_STORAGE, trimmed)
  else localStorage.removeItem(KEY_STORAGE)
}

/**
 * 直连版 chatCompletion：入参与 src/lib/llm.js 的 chatCompletion 一致。
 * @param {object} opts
 * @param {string} opts.system
 * @param {string} opts.user
 * @param {number} [opts.temperature=0.3]
 * @param {number} [opts.maxTokens]
 * @param {boolean} [opts.json=false]
 * @param {AbortSignal} [opts.signal]
 * @returns {Promise<string>} content 文本
 */
export async function directChatCompletion({ system, user, temperature = 0.3, maxTokens, json = false, signal }) {
  if (!getStoredKey()) throw new Error('未配置直连 Key')
  const body = {
    model: DIRECT_MODEL,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user }
    ],
    temperature,
    ...(json ? { response_format: { type: 'json_object' } } : {}),
    ...(maxTokens ? { max_tokens: maxTokens } : {}),
    // 与代理版一致：显式关闭思维链，避免 max_tokens 被内部推理耗尽
    thinking: { type: 'disabled' },
  }

  const res = await fetch(DIRECT_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getStoredKey()}` },
    body: JSON.stringify(body),
    signal
  })

  // 响应体只能读一次：先统一读成文本，再尝试按 JSON 解析（错误页可能是 HTML）
  const raw = await res.text()
  let data = null
  try {
    data = raw ? JSON.parse(raw) : null
  } catch {
    // 不是 JSON，保留原始文本用于错误提示
  }

  if (!res.ok) {
    const detail = data?.error?.message || data?.message || raw.slice(0, 200) || '无响应内容'
    throw new Error(`直连请求失败（HTTP ${res.status}）：${detail}`)
  }
  if (!data) throw new Error(`直连接口返回了非 JSON 内容：${raw.slice(0, 200)}`)

  const content = data?.choices?.[0]?.message?.content
  if (!content) {
    if (data?.choices?.[0]?.message?.reasoning_content) {
      throw new Error('直连输出的上限被内部推理（思维链）耗尽，正文为空。')
    }
    throw new Error('直连接口未返回有效内容')
  }
  return content.trim()
}
