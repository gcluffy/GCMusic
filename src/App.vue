<script setup lang="ts">
import { onMounted } from 'vue'
import LoginView from './views/LoginView.vue'
import { useSessionStore } from './stores/session'

const store = useSessionStore()
onMounted(() => void store.load())
</script>

<template>
  <div class="layout">
    <aside class="sidebar">
      <div class="logo">
        <span class="logo-mark">♪</span>
        <span>GCMusic</span>
      </div>
      <nav>
        <div class="nav-item active">账号登录</div>
        <div class="nav-item disabled" title="M2 阶段开放">聚合搜索</div>
        <div class="nav-item disabled" title="M2 阶段开放">正在播放</div>
      </nav>
      <div class="sidebar-footer">仅供个人自用<br />音源来自各平台官方服务</div>
    </aside>
    <main class="content">
      <LoginView />
    </main>
  </div>
</template>

<style scoped>
.layout {
  display: flex;
  height: 100vh;
}

.sidebar {
  width: 200px;
  flex-shrink: 0;
  background: #12141a;
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  padding: 20px 12px;
}

.logo {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  font-weight: 700;
  padding: 0 10px 24px;
}

.logo-mark {
  color: var(--accent);
  font-size: 22px;
}

nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nav-item {
  padding: 10px 12px;
  border-radius: 8px;
  color: var(--text-dim);
}

.nav-item.active {
  background: var(--bg-hover);
  color: var(--text);
}

.nav-item.disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.sidebar-footer {
  margin-top: auto;
  font-size: 11px;
  color: var(--text-dim);
  opacity: 0.7;
  padding: 0 10px;
  line-height: 1.6;
}

.content {
  flex: 1;
  overflow-y: auto;
  padding: 28px 32px;
}
</style>
