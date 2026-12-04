<script setup lang="ts">
import { computed } from 'vue'
import { usePlayerStore } from '../stores/player'
import { PLATFORM_NAMES, PLATFORM_COLORS, QUALITY_LABELS, type Quality } from '../types'

const player = usePlayerStore()

const cover = computed(() => {
  const url = player.currentTrack?.cover
  return url ? url.replace(/^http:\/\//, 'https://') : null
})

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
</script>

<template>
  <div class="player-bar">
    <div class="track-info">
      <img v-if="cover" class="cover" :src="cover" alt="" />
      <div v-else class="cover cover-placeholder">♪</div>
      <div class="text" v-if="player.currentTrack">
        <div class="name">
          {{ player.currentTrack.name }}
          <span v-if="player.currentResult?.isTrial" class="trial-tag">试听</span>
        </div>
        <div class="sub">
          {{ player.currentTrack.artists.join(' / ') }}
          <span
            class="src-badge"
            :style="{ color: PLATFORM_COLORS[player.currentTrack.platform] }"
          >
            · {{ PLATFORM_NAMES[player.currentTrack.platform] }}
            <template v-if="player.currentResult"> · {{ QUALITY_LABELS[player.currentResult.quality] }}</template>
          </span>
        </div>
      </div>
      <div class="text" v-else>
        <div class="name dim">{{ player.resolving ? '正在取址…' : '未在播放' }}</div>
        <div class="sub">搜索歌曲后点击播放</div>
      </div>
    </div>

    <div class="center">
      <div class="controls">
        <button class="ctrl" title="上一首" @click="player.prev()">⏮</button>
        <button class="ctrl play" :title="player.playing ? '暂停' : '播放'" @click="player.togglePlay()">
          {{ player.playing ? '❚❚' : '▶' }}
        </button>
        <button class="ctrl" title="下一首" @click="player.next()">⏭</button>
      </div>
      <div class="seek-row">
        <span class="time">{{ fmt(player.progress) }}</span>
        <input
          type="range"
          min="0"
          :max="Math.max(player.duration, 1)"
          step="0.5"
          :value="player.progress"
          :disabled="!player.currentTrack"
          @input="onSeek"
        />
        <span class="time">{{ fmt(player.duration) }}</span>
      </div>
    </div>

    <div class="right">
      <select class="quality" :value="player.quality" title="音质" @change="onQuality">
        <option value="lossless">无损 FLAC</option>
        <option value="exhigh">高品 320k</option>
        <option value="standard">标准 128k</option>
      </select>
      <div class="volume">
        <span class="vol-icon">🔊</span>
        <input type="range" min="0" max="1" step="0.01" :value="player.volume" @input="onVolume" />
      </div>
      <button class="ctrl" title="播放队列" @click="player.queueOpen = !player.queueOpen">☰</button>
    </div>
  </div>
</template>

<style scoped>
.player-bar {
  height: 84px;
  flex-shrink: 0;
  border-top: 1px solid var(--border);
  background: #12141a;
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 0 20px;
}

.track-info {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 300px;
  min-width: 0;
}

.cover {
  width: 52px;
  height: 52px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--bg-card);
}

.cover-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-dim);
  font-size: 20px;
}

.text {
  min-width: 0;
}

.name {
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.name.dim {
  color: var(--text-dim);
}

.trial-tag {
  font-size: 10px;
  color: var(--yellow);
  border: 1px solid var(--yellow);
  border-radius: 4px;
  padding: 0 4px;
  margin-left: 4px;
}

.sub {
  font-size: 12px;
  color: var(--text-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 3px;
}

.center {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.controls {
  display: flex;
  align-items: center;
  gap: 14px;
}

.ctrl {
  background: transparent;
  padding: 4px 8px;
  font-size: 14px;
  color: var(--text-dim);
  border-radius: 6px;
}

.ctrl:hover {
  color: var(--text);
  background: var(--bg-hover);
}

.ctrl.play {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--accent);
  color: #fff;
  font-size: 12px;
  padding: 0;
}

.ctrl.play:hover {
  background: #669cff;
}

.seek-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  max-width: 560px;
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
  gap: 12px;
  width: 300px;
  justify-content: flex-end;
}

.quality {
  background: var(--bg-card);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 5px 8px;
  font-size: 12px;
  outline: none;
}

.volume {
  display: flex;
  align-items: center;
  gap: 6px;
}

.vol-icon {
  font-size: 12px;
}

.volume input {
  width: 80px;
}

input[type='range'] {
  accent-color: var(--accent);
  height: 4px;
}
</style>
