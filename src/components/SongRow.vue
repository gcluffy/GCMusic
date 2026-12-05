<script setup lang="ts">
import { computed } from 'vue'
import Icon from './Icon.vue'
import { usePlayerStore } from '../stores/player'
import { useFavoritesStore } from '../stores/favorites'
import { PLATFORM_NAMES, PLATFORM_COLORS, type Platform, type SongGroup } from '../types'

const props = defineProps<{
  group: SongGroup
  /** 排行榜序号（1 起）；提供后默认显示名次，悬停显示播放 */
  rank?: number
  /** 显示移除按钮（我喜欢页） */
  removable?: boolean
}>()

const emit = defineEmits<{ play: []; remove: [] }>()

const player = usePlayerStore()
const favorites = useFavoritesStore()

const track = computed(() => props.group.candidates[0])
const isCurrent = computed(() => player.currentGroup?.key === props.group.key)
const isPlaying = computed(() => isCurrent.value && player.playing)
const liked = computed(() => favorites.has(props.group.key))

const cover = computed(() => {
  const url = props.group.candidates.find((t) => t.cover)?.cover
  return url ? url.replace(/^http:\/\//, 'https://') : null
})

const platforms = computed<Platform[]>(() => [...new Set(props.group.candidates.map((t) => t.platform))])

function badgeStyle(p: Platform) {
  const c = PLATFORM_COLORS[p]
  return { color: c, background: `color-mix(in srgb, ${c} 14%, transparent)` }
}

function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

async function toggleLike() {
  const added = await favorites.toggle(props.group)
  player.toast(added ? `已添加到我喜欢：${track.value.name}` : '已从我喜欢移除')
}

function onPlay() {
  if (isCurrent.value) player.togglePlay()
  else emit('play')
}
</script>

<template>
  <div class="song-row" :class="{ current: isCurrent }" @dblclick="onPlay">
    <div class="lead">
      <span v-if="isPlaying" class="eq" title="正在播放"><i /><i /><i /></span>
      <button v-else class="icon-btn play" title="播放" @click="onPlay">
        <Icon name="play" :size="16" />
      </button>
      <span v-if="rank != null && !isPlaying" class="rank nums" :class="{ top: rank <= 3 }">{{ rank }}</span>
    </div>

    <img v-if="cover" class="cover" :src="cover" alt="" loading="lazy" />
    <div v-else class="cover placeholder"><Icon name="music" :size="18" /></div>

    <div class="meta">
      <div class="name-line">
        <span class="name">{{ track.name }}</span>
        <span v-if="track.vipOnly" class="vip-tag">VIP</span>
      </div>
      <div class="artists">{{ track.artists.join(' / ') }}</div>
    </div>

    <div class="album">{{ track.album }}</div>

    <div class="badges">
      <span v-for="p in platforms" :key="p" class="p-badge" :style="badgeStyle(p)">
        {{ PLATFORM_NAMES[p] }}
      </span>
    </div>

    <div class="duration nums">{{ fmtDuration(track.durationMs) }}</div>

    <div class="actions">
      <button
        class="icon-btn like"
        :class="{ liked }"
        :title="liked ? '从我喜欢移除' : '添加到我喜欢'"
        @click="toggleLike"
      >
        <Icon :name="liked ? 'heart-fill' : 'heart'" :size="16" />
      </button>
      <button v-if="removable" class="icon-btn danger" title="移除" @click="emit('remove')">
        <Icon name="trash" :size="15" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.song-row {
  display: grid;
  /* 来源/操作列固定宽：徽章数量不同也不影响各行列对齐 */
  grid-template-columns: 40px 44px minmax(180px, 2fr) minmax(90px, 1fr) 150px 52px 64px;
  align-items: center;
  gap: 12px;
  padding: 7px 10px;
  border-radius: var(--radius-s);
  position: relative;
  transition: background 0.12s;
}
.song-row:hover {
  background: var(--surface);
}
.song-row.current {
  background: var(--accent-soft);
}
.song-row.current::before {
  content: '';
  position: absolute;
  left: 0;
  top: 8px;
  bottom: 8px;
  width: 3px;
  border-radius: 2px;
  background: var(--accent);
}
.song-row.current .name {
  color: var(--accent-strong);
}

.lead {
  position: relative;
  width: 40px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.rank {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: var(--text-faint);
  pointer-events: none;
}
.rank.top {
  color: var(--yellow);
  font-weight: 700;
}
/* 有名次时：默认名次，悬停行才露出播放键 */
.lead:has(.rank) .play {
  opacity: 0;
}
.song-row:hover .lead:has(.rank) .play {
  opacity: 1;
}
.song-row:hover .lead:has(.rank) .rank {
  opacity: 0;
}
.play {
  border-radius: 50%;
  border: 1px solid var(--border);
  transition: opacity 0.12s, background 0.15s, color 0.15s;
}
.play:hover {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}

/* 播放中均衡器动画 */
.eq {
  display: flex;
  align-items: flex-end;
  gap: 2.5px;
  height: 16px;
}
.eq i {
  width: 3px;
  border-radius: 1.5px;
  background: var(--accent);
  animation: eq-bounce 0.9s ease-in-out infinite;
}
.eq i:nth-child(1) {
  animation-delay: 0s;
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
    height: 5px;
  }
  50% {
    height: 15px;
  }
}

.cover {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-s);
  object-fit: cover;
  background: var(--surface-2);
}
.cover.placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-faint);
}

.meta {
  min-width: 0;
}
.name-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.name {
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.artists {
  font-size: 12px;
  color: var(--text-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 2px;
}

.album {
  min-width: 0;
  font-size: 12px;
  color: var(--text-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.badges {
  display: flex;
  gap: 4px;
  min-width: 0;
  overflow: hidden;
}

.duration {
  text-align: right;
  font-size: 12px;
  color: var(--text-dim);
}

.actions {
  display: flex;
  gap: 2px;
  justify-content: flex-end;
}
.like.liked {
  color: var(--red);
}
.like.liked:hover {
  color: var(--red);
  background: rgba(255, 107, 107, 0.1);
}
/* 未收藏时心形淡显，悬停行才清晰 */
.like:not(.liked) {
  opacity: 0.45;
}
.song-row:hover .like:not(.liked) {
  opacity: 1;
}
</style>
