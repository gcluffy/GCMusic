<script setup lang="ts">
import Icon from './Icon.vue'
import { usePlayerStore } from '../stores/player'
import { PLATFORM_NAMES, PLATFORM_COLORS } from '../types'

const player = usePlayerStore()

function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
</script>

<template>
  <Transition name="slide">
    <div v-if="player.queueOpen" class="drawer">
      <div class="drawer-head">
        <span class="drawer-title">播放队列 <span class="count nums">{{ player.queue.length }}</span></span>
        <button class="icon-btn" title="关闭" @click="player.queueOpen = false">
          <Icon name="close" :size="16" />
        </button>
      </div>
      <div class="drawer-body">
        <div
          v-for="(group, i) in player.queue"
          :key="group.key"
          class="item"
          :class="{ current: i === player.currentIndex }"
          @dblclick="player.playGroupAt(i)"
        >
          <span class="idx nums">
            <span v-if="i === player.currentIndex && player.playing" class="eq"><i /><i /><i /></span>
            <template v-else>{{ i + 1 }}</template>
          </span>
          <div class="meta">
            <div class="name">{{ group.candidates[0].name }}</div>
            <div class="artists">{{ group.candidates[0].artists.join(' / ') }}</div>
          </div>
          <span
            class="p-badge"
            :style="{
              color: PLATFORM_COLORS[group.candidates[0].platform],
              background: `color-mix(in srgb, ${PLATFORM_COLORS[group.candidates[0].platform]} 14%, transparent)`
            }"
          >
            {{ PLATFORM_NAMES[group.candidates[0].platform] }}
          </span>
          <span class="dur nums">{{ fmtDuration(group.candidates[0].durationMs) }}</span>
        </div>
        <div v-if="player.queue.length === 0" class="empty-state">
          <Icon name="queue" :size="32" />
          <div>队列为空</div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.drawer {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 84px;
  width: 340px;
  background: var(--surface);
  border-left: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  z-index: 35;
  box-shadow: -12px 0 32px rgba(31, 41, 55, 0.12);
}
.slide-enter-active,
.slide-leave-active {
  transition: transform 0.22s ease, opacity 0.22s ease;
}
.slide-enter-from,
.slide-leave-to {
  transform: translateX(40px);
  opacity: 0;
}

.drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-bottom: 1px solid var(--border-soft);
}
.drawer-title {
  font-weight: 700;
  font-size: 14px;
}
.count {
  font-size: 11px;
  font-weight: 400;
  color: var(--text-dim);
  background: var(--surface-3);
  border-radius: 9px;
  padding: 1px 8px;
  margin-left: 6px;
}

.drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}

.item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: var(--radius-s);
  transition: background 0.12s;
}
.item:hover {
  background: var(--surface-2);
}
.item.current {
  background: var(--accent-soft);
}
.item.current .name {
  color: var(--accent-strong);
}

.idx {
  width: 24px;
  text-align: center;
  font-size: 11px;
  color: var(--text-faint);
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.eq {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 12px;
}
.eq i {
  width: 2.5px;
  border-radius: 1px;
  background: var(--accent);
  animation: eq-bounce 0.9s ease-in-out infinite;
}
.eq i:nth-child(2) {
  animation-delay: 0.25s;
}
.eq i:nth-child(3) {
  animation-delay: 0.5s;
}
@keyframes eq-bounce {
  0%,
  100% {
    height: 4px;
  }
  50% {
    height: 12px;
  }
}

.meta {
  flex: 1;
  min-width: 0;
}
.name {
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.artists {
  font-size: 11px;
  color: var(--text-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 2px;
}
.dur {
  font-size: 11px;
  color: var(--text-dim);
  flex-shrink: 0;
}
</style>
