// EPUB 阅读器：纯前端解析本地 .epub 文件，无任何服务端依赖
export default {
  slug: 'epub-reader',
  title: 'EPUB 阅读器',
  emoji: '📚',
  description: '在浏览器里直接打开本地 EPUB 电子书：目录跳转、字号与主题调节、自动记住每本书的阅读进度，文件不离开本地。',
  order: 4,
  routes: [
    {
      path: '/epub',
      name: 'epub-reader',
      loader: () => import('./pages/EpubReader.vue'),
      meta: { title: 'EPUB 阅读器' }
    }
  ]
}
