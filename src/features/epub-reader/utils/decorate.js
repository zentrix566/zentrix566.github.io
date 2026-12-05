// EPUB 划选标注的纯 DOM 工具：把选区按文本节点切成 span 包裹，
// 四种样式（高亮/划线/波浪线/想法）只是 class 不同，样式由 rendition.themes 注入 iframe。
// 共享 class `epubx-deco` 配合 contents.range(cfi, 'epubx-deco') 的 ignoreClass，
// 保证已有标注不会干扰后续 CFI 解析的文本偏移。

export const ANNO_IGNORE_CLASS = 'epubx-deco'

// kind → 包裹 span 的样式 class（themes.default 里按 class 注入规则）
export const KIND_CLASS = {
  highlight: 'epubx-hl',
  underline: 'epubx-ul',
  wavy: 'epubx-wavy',
  note: 'epubx-note'
}

/**
 * 把一个 DOM Range 按其中的文本节点逐段包上标注 span。
 * 跨段落/跨元素的选择会生成多个兄弟 span，视觉上连成一片。
 * @returns {Element[]} 本次新插入的 span 列表
 */
export function decorateRange(doc, range, id, kindClass) {
  const root = range.commonAncestorContainer
  const rootNode = root.nodeType === 1 ? root : root.parentNode
  if (!rootNode) return []

  const textNodes = []
  const walker = doc.createTreeWalker(rootNode, doc.defaultView.NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      range.intersectsNode(node) && node.textContent && node.textContent.trim()
        ? doc.defaultView.NodeFilter.FILTER_ACCEPT
        : doc.defaultView.NodeFilter.FILTER_REJECT
  })
  while (walker.nextNode()) textNodes.push(walker.currentNode)
  if (!textNodes.length) return []

  const spans = []
  for (const node of textNodes) {
    let start = 0
    let end = node.textContent.length
    if (node === range.startContainer) start = range.startOffset
    if (node === range.endContainer) end = range.endOffset
    if (end <= start) continue

    let target = node
    if (start > 0) target = target.splitText(start)
    if (end - start < target.textContent.length) target.splitText(end - start)

    const span = doc.createElement('span')
    span.setAttribute('data-epubx-id', id)
    span.setAttribute('class', `${kindClass} ${ANNO_IGNORE_CLASS}`)
    target.parentNode.insertBefore(span, target)
    span.appendChild(target)
    spans.push(span)
  }
  return spans
}

/**
 * 摘掉某条标注的所有 span（保留文字），并合并被拆开的文本节点。
 */
export function undecorate(doc, id) {
  if (!doc || !doc.body) return
  const spans = Array.from(doc.querySelectorAll(`[data-epubx-id="${id}"]`))
  if (!spans.length) return
  const parents = new Set()
  for (const span of spans) {
    if (span.parentNode) {
      parents.add(span.parentNode)
      while (span.firstChild) span.parentNode.insertBefore(span.firstChild, span)
      span.remove()
    }
  }
  for (const parent of parents) parent.normalize()
}
