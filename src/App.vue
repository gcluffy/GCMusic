<script setup lang="ts">
import { onMounted, ref } from 'vue'
import LoginView from './views/LoginView.vue'
import SearchView from './views/SearchView.vue'
import PlayerBar from './components/PlayerBar.vue'
import QueueDrawer from './components/QueueDrawer.vue'
import { useSessionStore } from './stores/session'
import { usePlayerStore } from './stores/player'

const store = useSessionStore()
const player = usePlayerStore()
const view = ref<'login' | 'search'>('login')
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
        <div class="nav-item" :class="{ active: view === 'login' }" @click="view = 'login'">账号登录</div>
        <div class="nav-item" :class="{ active: view === 'search' }" @click="view = 'search'">聚合搜索</div>
      </nav>
      <div class="sidebar-footer">仅供个人自用<br />音源来自各平台官方服务</div>
    </aside>
    <div class="main-col">
      <main class="content">
        <SearchView v-if="view === 'search'" />
        <LoginView v-else />
      </main>
      <PlayerBar />
    </div>
    <QueueDrawer />
    <div class="toasts">
      <div v-for="t in player.toasts" :key="t.id" class="toast">{{ t.text }}</div>
    </div>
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
  cursor: pointer;
}

.nav-item.active {
  background: var(--bg-hover);
  color: var(--text);
}

.sidebar-footer {
  margin-top: auto;
  font-size: 11px;
  color: var(--text-dim);
  opacity: 0.7;
  padding: 0 10px;
  line-height: 1.6;
}

.main-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.content {
  flex: 1;
  overflow-y: auto;
  padding: 28px 32px;
}

.toasts {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  z-index: 50;
  pointer-events: none;
}

.toast {
  background: #222836;
  border: 1px solid var(--border);
  color: var(--text);
  border-radius: 8px;
  padding: 8px 16px;
  font-size: 13px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
}
</style>
