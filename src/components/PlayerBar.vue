<script setup lang="ts">
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import { usePlayerStore } from '../stores/player'
import { useFavoritesStore } from '../stores/favorites'
import { PLATFORM_NAMES, PLATFORM_COLORS, QUALITY_LABELS, type Quality } from '../types'

const player = usePlayerStore()
const favorites = useFavoritesStore()

const cover = computed(() => {
  const url = player.currentTrack?.cover
  return url ? url.replace(/^http:\/\//, 'https://') : null
})

const liked = computed(() => !!player.currentGroup && favorites.has(player.currentGroup.key))

const seekFill = computed(() =>
  player.duration > 0 ? `${Math.min(100, (player.progress / player.duration) * 100)}%` : '0%'
)
const volFill = computed(() => `${player.volume * 100}%`)

function fmt(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0
  const s = Math.floor(sec)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function onSeek(e: Event) {
  player.seek(Number((e.target as HTMLInputElement).value))
}
function onVolume(e: Event) {
  player.setVolume(Number((e.target as HTMLInputElement).value))
}
function onQuality(e: Event) {
  void player.setQuality((e.target as HTMLSelectElement).value as Quality)
}

let lastVolume = 0.1
function toggleMute() {
  if (player.volume > 0) {
    lastVolume = player.volume
    player.setVolume(0)
  } else {
    player.setVolume(lastVolume || 0.1)
  }
}

async function toggleLike() {
  if (!player.currentGroup) return
  const added = await favorites.toggle(player.currentGroup)
  player.toast(added ? '已添加到我喜欢' : '已从我喜欢移除')
}

function toggleLyrics() {
  player.lyricsOpen = !player.lyricsOpen
  if (player.lyricsOpen) player.queueOpen = false
}
function toggleQueue() {
  player.queueOpen = !player.queueOpen
  if (player.queueOpen) player.lyricsOpen = false
}
</script>

<template>
  <div class="player-bar">
    <!-- 左：曲目信息 + 收藏 -->
    <div class="track-info">
      <button class="cover-btn" :title="player.lyricsOpen ? '收起播放界面' : '打开播放界面'" @click="toggleLyrics">
        <img v-if="cover" class="cover" :src="cover" alt="" />
        <div v-else class="cover placeholder"><Icon name="music" :size="20" /></div>
      </button>
      <div class="text" v-if="player.currentTrack">
        <div class="name">
          {{ player.currentTrack.name }}
          <span v-if="player.currentResult?.isTrial" class="vip-tag">试听</span>
        </div>
        <div class="sub">
          <span class="artists">{{ player.currentTrack.artists.join(' / ') }}</span>
          <span
            class="p-badge src"
            :style="{
              color: PLATFORM_COLORS[player.currentTrack.platform],
              background: `color-mix(in srgb, ${PLATFORM_COLORS[player.currentTrack.platform]} 14%, transparent)`
            }"
          >
            {{ PLATFORM_NAMES[player.currentTrack.platform] }}
          </span>
          <span v-if="player.currentResult" class="quality-text nums">
            {{ QUALITY_LABELS[player.currentResult.quality] }}
          </span>
        </div>
      </div>
      <div class="text" v-else>
        <div class="name dim">{{ player.resolving ? '正在取址…' : '未在播放' }}</div>
        <div class="sub">搜索或打开排行榜开始听歌</div>
      </div>
      <button
        v-if="player.currentGroup"
        class="icon-btn like"
        :class="{ liked }"
        :title="liked ? '从我喜欢移除' : '添加到我喜欢'"
        @click="toggleLike"
      >
        <Icon :name="liked ? 'heart-fill' : 'heart'" :size="17" />
      </button>
    </div>

    <!-- 中：控制 + 进度 -->
    <div class="center">
      <div class="controls">
        <button class="icon-btn" title="上一首" @click="player.prev()"><Icon name="prev" :size="18" /></button>
        <button class="play-main" :title="player.playing ? '暂停' : '播放'" @click="player.togglePlay()">
          <div v-if="player.resolving" class="spinner small" />
          <Icon v-else :name="player.playing ? 'pause' : 'play'" :size="18" />
        </button>
        <button class="icon-btn" title="下一首" @click="player.next()"><Icon name="next" :size="18" /></button>
      </div>
      <div class="seek-row">
        <span class="time nums">{{ fmt(player.progress) }}</span>
        <input
          type="range"
          min="0"
          :max="Math.max(player.duration, 1)"
          step="0.5"
          :value="player.progress"
          :style="{ '--fill': seekFill }"
          :disabled="!player.currentTrack"
          @input="onSeek"
        />
        <span class="time nums">{{ fmt(player.duration) }}</span>
      </div>
    </div>

    <!-- 右：歌词 / 音质 / 音量 / 队列 -->
    <div class="right">
      <button class="icon-btn" :class="{ active: player.lyricsOpen }" title="播放界面 / 歌词" @click="toggleLyrics">
        <Icon name="lyric" :size="17" />
      </button>
      <select class="styled quality" :value="player.quality" title="音质" @change="onQuality">
        <option value="lossless">无损 FLAC</option>
        <option value="exhigh">高品 320k</option>
        <option value="standard">标准 128k</option>
      </select>
      <div class="volume">
        <button class="icon-btn" :title="player.volume > 0 ? '静音' : '取消静音'" @click="toggleMute">
          <Icon :name="player.volume > 0 ? 'volume' : 'volume-mute'" :size="17" />
        </button>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          :value="player.volume"
          :style="{ '--fill': volFill }"
          @input="onVolume"
        />
      </div>
      <button class="icon-btn" :class="{ active: player.queueOpen }" title="播放队列" @click="toggleQueue">
        <Icon name="queue" :size="17" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.player-bar {
  height: 84px;
  flex-shrink: 0;
  border-top: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 86%, transparent);
  backdrop-filter: blur(18px);
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 20px;
  padding: 0 20px;
}

.track-info {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.cover-btn {
  padding: 0;
  background: transparent;
  border-radius: 10px;
  flex-shrink: 0;
  line-height: 0;
}
.cover-btn:hover {
  background: transparent;
  filter: brightness(1.15);
}
.cover {
  width: 52px;
  height: 52px;
  border-radius: 10px;
  object-fit: cover;
  background: var(--surface-2);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4);
}
.cover.placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-faint);
}

.text {
  min-width: 0;
}
.name {
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: flex;
  align-items: center;
  gap: 6px;
}
.name.dim {
  color: var(--text-dim);
  font-weight: 400;
}
.sub {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--text-dim);
  margin-top: 4px;
  min-width: 0;
}
.artists {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.src {
  flex-shrink: 0;
}
.quality-text {
  flex-shrink: 0;
  color: var(--text-faint);
  font-size: 11px;
}
.like.liked {
  color: var(--red);
}
.like.liked:hover {
  color: var(--red);
  background: rgba(255, 107, 107, 0.1);
}

.center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: clamp(320px, 42vw, 560px);
}
.controls {
  display: flex;
  align-items: center;
  gap: 16px;
}
.play-main {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #5b8cff, #7a6bff);
  color: #fff;
  box-shadow: 0 4px 16px rgba(91, 140, 255, 0.4);
  transition: transform 0.1s, box-shadow 0.15s, filter 0.15s;
}
.play-main:hover {
  background: linear-gradient(135deg, #5b8cff, #7a6bff);
  filter: brightness(1.12);
  box-shadow: 0 6px 20px rgba(91, 140, 255, 0.55);
}
.play-main:active {
  transform: scale(0.92);
}
.spinner.small {
  width: 16px;
  height: 16px;
  border-width: 2px;
  border-color: rgba(255, 255, 255, 0.35);
  border-top-color: #fff;
}

.seek-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
}
.seek-row input[type='range'] {
  flex: 1;
}
.time {
  font-size: 11px;
  color: var(--text-dim);
  width: 36px;
  text-align: center;
  flex-shrink: 0;
}

.right {
  display: flex;
  align-items: center;
  gap: 8px;
  justify-content: flex-end;
  min-width: 0;
}
.quality {
  background-color: var(--surface-2);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: var(--radius-s);
  padding: 6px 28px 6px 10px;
  font-size: 12px;
  font-family: inherit;
  outline: none;
}
.volume {
  display: flex;
  align-items: center;
  gap: 4px;
}
.volume input {
  width: 76px;
}
</style>
