<template>
  <div class="app-shell">
    <header class="site-header">
      <div class="header-inner">
        <RouterLink class="brand" to="/">zentrix566</RouterLink>
        <nav class="site-nav">
          <RouterLink to="/changelog">更新日志</RouterLink>
        </nav>
      </div>
    </header>
    <main class="main-content">
      <RouterView />
    </main>
    <footer class="site-footer">
      <p>© {{ year }} Zentrix. 个人小游戏合集。</p>
      <p class="friend-links">
        友情链接：<a href="https://zentrix566.top/" target="_blank" rel="noopener">Zentrix · 个人索引</a>
        <span class="friend-sep">｜</span><a href="https://todo.upvibe.site/" target="_blank" rel="noopener">小曼todo</a>
      </p>
    </footer>
  </div>
</template>

<script setup>
const year = new Date().getFullYear()
</script>
