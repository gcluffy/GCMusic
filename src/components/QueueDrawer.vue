<script setup lang="ts">
import { usePlayerStore } from '../stores/player'
import { PLATFORM_NAMES, PLATFORM_COLORS } from '../types'

const player = usePlayerStore()

function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
</script>

<template>
  <div v-if="player.queueOpen" class="drawer">
    <div class="drawer-head">
      <span>播放队列（{{ player.queue.length }}）</span>
      <button class="close" @click="player.queueOpen = false">✕</button>
    </div>
    <div class="drawer-body">
      <div
        v-for="(group, i) in player.queue"
        :key="group.key"
        class="item"
        :class="{ current: i === player.currentIndex }"
        @dblclick="player.playGroupAt(i)"
      >
        <span class="idx">{{ i + 1 }}</span>
        <div class="meta">
          <div class="name">{{ group.candidates[0].name }}</div>
          <div class="artists">{{ group.candidates[0].artists.join(' / ') }}</div>
        </div>
        <span
          class="badge"
          :style="{ color: PLATFORM_COLORS[group.candidates[0].platform] }"
        >
          {{ PLATFORM_NAMES[group.candidates[0].platform] }}
        </span>
        <span class="dur">{{ fmtDuration(group.candidates[0].durationMs) }}</span>
      </div>
      <div v-if="player.queue.length === 0" class="empty">队列为空</div>
    </div>
  </div>
</template>

<style scoped>
.drawer {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 84px;
  width: 340px;
  background: #14171e;
  border-left: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  z-index: 20;
  box-shadow: -8px 0 24px rgba(0, 0, 0, 0.4);
}

.drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-bottom: 1px solid var(--border);
  font-weight: 600;
}

.close {
  background: transparent;
  padding: 4px 8px;
  color: var(--text-dim);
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
  border-radius: 8px;
}

.item:hover {
  background: var(--bg-hover);
}

.item.current {
  background: var(--bg-card);
}

.item.current .name {
  color: var(--accent);
}

.idx {
  width: 24px;
  text-align: right;
  font-size: 11px;
  color: var(--text-dim);
  flex-shrink: 0;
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

.badge {
  font-size: 11px;
  flex-shrink: 0;
}

.dur {
  font-size: 11px;
  color: var(--text-dim);
  flex-shrink: 0;
}

.empty {
  color: var(--text-dim);
  text-align: center;
  padding: 40px 0;
}
</style>
