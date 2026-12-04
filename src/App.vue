<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import SearchView from './views/SearchView.vue'
import FavoritesView from './views/FavoritesView.vue'
import ChartsView from './views/ChartsView.vue'
import PlayerBar from './components/PlayerBar.vue'
import QueueDrawer from './components/QueueDrawer.vue'
import LyricsDrawer from './components/LyricsDrawer.vue'
import LoginModal from './components/LoginModal.vue'
import SettingsModal from './components/SettingsModal.vue'
import Icon from './components/Icon.vue'
import { useSessionStore } from './stores/session'
import { usePlayerStore } from './stores/player'
import { useSettingsStore } from './stores/settings'
import { useFavoritesStore } from './stores/favorites'

const session = useSessionStore()
const player = usePlayerStore()
const settings = useSettingsStore()
const favorites = useFavoritesStore()

type View = 'search' | 'favorites' | 'charts'
const view = ref<View>('search')
const loginOpen = ref(false)
const settingsOpen = ref(false)

const loggedInCount = computed(
  () => (['netease', 'qq', 'kugou'] as const).filter((p) => session.sessions[p].valid).length
)

let offHotkey: (() => void) | null = null

onMounted(() => {
  void session.load()
  void settings.load()
  void favorites.load()
  offHotkey = window.gcmusic.onHotkey((action) => {
    if (action === 'play-pause') player.togglePlay()
    else if (action === 'prev') player.prev()
    else if (action === 'next') player.next()
  })
})
onBeforeUnmount(() => offHotkey?.())

const navItems: { id: View; label: string; icon: string }[] = [
  { id: 'search', label: '搜索', icon: 'search' },
  { id: 'favorites', label: '我喜欢', icon: 'heart' },
  { id: 'charts', label: '排行榜', icon: 'chart' }
]
</script>

<template>
  <div class="layout">
    <aside class="sidebar">
      <div class="logo">
        <span class="logo-mark"><Icon name="music" :size="17" /></span>
        <div class="logo-text">
          <span class="logo-name">GCMusic</span>
          <span class="logo-sub">聚合播放器</span>
        </div>
      </div>

      <nav>
        <button
          v-for="item in navItems"
          :key="item.id"
          class="nav-item"
          :class="{ active: view === item.id }"
          @click="view = item.id"
        >
          <Icon :name="item.icon" :size="17" />
          <span>{{ item.label }}</span>
          <span v-if="item.id === 'favorites' && favorites.groups.length" class="count nums">
            {{ favorites.groups.length }}
          </span>
        </button>
      </nav>

      <div class="sidebar-bottom">
        <button class="nav-item" :class="{ active: loginOpen }" @click="loginOpen = true">
          <Icon name="login" :size="17" />
          <span>登录</span>
          <span class="login-state" :class="{ on: loggedInCount > 0 }">
            {{ loggedInCount > 0 ? `${loggedInCount}/3` : '' }}
          </span>
        </button>
        <button class="nav-item" :class="{ active: settingsOpen }" @click="settingsOpen = true">
          <Icon name="settings" :size="17" />
          <span>设置</span>
        </button>
        <div class="sidebar-footer">仅供个人自用 · 音源来自各平台官方服务</div>
      </div>
    </aside>

    <div class="main-col">
      <main class="content">
        <SearchView v-if="view === 'search'" />
        <FavoritesView v-else-if="view === 'favorites'" />
        <ChartsView v-else />
      </main>
      <PlayerBar />
    </div>

    <QueueDrawer />
    <LyricsDrawer />
    <LoginModal v-if="loginOpen" @close="loginOpen = false" />
    <SettingsModal v-if="settingsOpen" @close="settingsOpen = false" />

    <TransitionGroup name="toast" tag="div" class="toasts">
      <div v-for="t in player.toasts" :key="t.id" class="toast">{{ t.text }}</div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.layout {
  display: flex;
  height: 100vh;
  background: var(--bg);
}

.sidebar {
  width: 212px;
  flex-shrink: 0;
  background: var(--surface);
  border-right: 1px solid var(--border-soft);
  display: flex;
  flex-direction: column;
  padding: 18px 12px 14px;
}

.logo {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 10px 22px;
}
.logo-mark {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: linear-gradient(135deg, #5b8cff, #8f6bff);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  box-shadow: 0 4px 14px rgba(91, 140, 255, 0.35);
}
.logo-text {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}
.logo-name {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.3px;
}
.logo-sub {
  font-size: 10px;
  color: var(--text-faint);
}

nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 12px;
  border-radius: 10px;
  background: transparent;
  color: var(--text-dim);
  font-size: 13.5px;
  text-align: left;
  transition: background 0.15s, color 0.15s;
}
.nav-item:hover {
  background: var(--surface-2);
  color: var(--text);
}
.nav-item.active {
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-weight: 600;
}
.nav-item .count {
  margin-left: auto;
  font-size: 11px;
  font-weight: 400;
  background: var(--surface-3);
  color: var(--text-dim);
  border-radius: 9px;
  padding: 1px 8px;
}
.nav-item.active .count {
  background: rgba(91, 140, 255, 0.22);
  color: var(--accent-strong);
}

.sidebar-bottom {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  border-top: 1px solid var(--border-soft);
  padding-top: 10px;
}
.login-state {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-faint);
}
.login-state.on {
  color: var(--green);
}
.sidebar-footer {
  font-size: 10px;
  color: var(--text-faint);
  opacity: 0.75;
  padding: 10px 12px 0;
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
  padding: 26px 30px 20px;
}

/* 通知：右下角、播放条上方 */
.toasts {
  position: fixed;
  right: 18px;
  bottom: 100px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  z-index: 60;
  pointer-events: none;
}
.toast {
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-left: 3px solid var(--accent);
  color: var(--text);
  border-radius: 10px;
  padding: 9px 16px;
  font-size: 13px;
  box-shadow: var(--shadow-pop);
  max-width: 360px;
}
.toast-enter-active,
.toast-leave-active {
  transition: transform 0.22s ease, opacity 0.22s ease;
}
.toast-enter-from {
  transform: translateY(12px);
  opacity: 0;
}
.toast-leave-to {
  transform: translateX(20px);
  opacity: 0;
}
</style>
