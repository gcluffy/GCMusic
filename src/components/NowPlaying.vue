<script setup lang="ts">
/** 沉浸式「正在播放」全屏界面：点播放条封面进入，再点封面 / 右上角收起 / Esc 返回 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { toRaw } from 'vue'
import Icon from './Icon.vue'
import { usePlayerStore } from '../stores/player'
import { useSettingsStore } from '../stores/settings'
import { useFavoritesStore } from '../stores/favorites'
import { PLATFORM_NAMES, PLATFORM_COLORS, QUALITY_LABELS, type LyricLine, type Quality } from '../types'

const player = usePlayerStore()
const settings = useSettingsStore()
const favorites = useFavoritesStore()

/* ---------- 歌词 ---------- */
const lines = ref<LyricLine[]>([])
const loading = ref(false)
const failed = ref(false)
const bodyRef = ref<HTMLElement | null>(null)
let fetchToken = 0

function parseLrc(text: string): LyricLine[] {
  const out: LyricLine[] = []
  for (const raw of text.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2}(?:\.\d{1,3})?)\]/g)]
    if (!stamps.length) continue
    const content = raw.replace(/\[\d{1,3}:\d{1,2}(?:\.\d{1,3})?\]/g, '').trim()
    if (!content) continue
    for (const m of stamps) {
      out.push({ time: Number(m[1]) * 60 + Number(m[2]), text: content })
    }
  }
  return out.sort((a, b) => a.time - b.time)
}

watch(
  () => player.currentTrack,
  async (track) => {
    const token = ++fetchToken
    lines.value = []
    failed.value = false
    if (!track) return
    loading.value = true
    try {
      const lrc = await window.gcmusic.lyricGet(toRaw(track))
      if (token !== fetchToken) return
      lines.value = lrc ? parseLrc(lrc) : []
      failed.value = !lines.value.length
    } catch {
      if (token === fetchToken) failed.value = true
    } finally {
      if (token === fetchToken) loading.value = false
    }
  },
  { immediate: true }
)

const activeIndex = computed(() => {
  const t = player.progress + 0.25
  let idx = -1
  for (let i = 0; i < lines.value.length; i++) {
    if (lines.value[i].time <= t) idx = i
    else break
  }
  return idx
})

watch(activeIndex, async () => {
  await nextTick()
  const body = bodyRef.value
  const el = body?.querySelector<HTMLElement>('.line.active')
  if (body && el) {
    body.scrollTo({ top: el.offsetTop - body.clientHeight / 2 + el.clientHeight / 2, behavior: 'smooth' })
  }
})

const lyricStyle = computed(() => {
  const l = settings.settings?.lyric
  return { fontSize: `${l?.fontSize ?? 16}px`, fontFamily: l?.fontFamily || undefined }
})
const activeColor = computed(() => settings.settings?.lyric.color ?? '#e8ebf4')

/* ---------- 曲目信息 ---------- */
const cover = computed(() => {
  const url = player.currentTrack?.cover
  return url ? url.replace(/^http:\/\//, 'https://') : null
})
const liked = computed(() => !!player.currentGroup && favorites.has(player.currentGroup.key))
const platformColor = computed(() =>
  player.currentTrack ? PLATFORM_COLORS[player.currentTrack.platform] : '#5b8cff'
)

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
function seekTo(line: LyricLine) {
  player.seek(line.time)
}
async function toggleLike() {
  if (!player.currentGroup) return
  const added = await favorites.toggle(player.currentGroup)
  player.toast(added ? '已添加到我喜欢' : '已从我喜欢移除')
}
function close() {
  player.lyricsOpen = false
}
function toggleQueue() {
  player.queueOpen = !player.queueOpen
}

function onKeydown(e: KeyboardEvent) {
  // 有弹窗（登录/设置）盖在上层时，Esc 交给弹窗处理
  if (e.key === 'Escape' && !document.querySelector('.modal-backdrop')) close()
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Transition name="np">
    <div v-if="player.lyricsOpen" class="now-playing">
      <!-- 封面模糊背景 -->
      <div class="np-bg">
        <img v-if="cover" :src="cover" alt="" />
        <div class="np-bg-mask" />
      </div>

      <div class="np-head">
        <span class="np-label">正在播放</span>
        <button class="icon-btn collapse" title="收起（Esc）" @click="close">
          <Icon name="chevron-down" :size="20" />
        </button>
      </div>

      <div class="np-body">
        <!-- 左：大封面 + 曲目信息 -->
        <div class="np-left">
          <div class="big-cover-wrap" :class="{ spinning: player.playing }" title="点击收起" @click="close">
            <img v-if="cover" class="big-cover" :src="cover" alt="" />
            <div v-else class="big-cover placeholder"><Icon name="music" :size="64" /></div>
          </div>
          <div class="np-title">
            {{ player.currentTrack?.name ?? '未在播放' }}
            <span v-if="player.currentResult?.isTrial" class="vip-tag">试听</span>
          </div>
          <div class="np-artist">{{ player.currentTrack?.artists.join(' / ') ?? '搜索或打开排行榜开始听歌' }}</div>
          <div class="np-tags">
            <span
              v-if="player.currentTrack"
              class="p-badge"
              :style="{ color: platformColor, background: `color-mix(in srgb, ${platformColor} 16%, transparent)` }"
            >
              {{ PLATFORM_NAMES[player.currentTrack.platform] }}
            </span>
            <span v-if="player.currentResult" class="p-badge quality-badge">
              {{ QUALITY_LABELS[player.currentResult.quality] }}
            </span>
            <button
              v-if="player.currentGroup"
              class="icon-btn like"
              :class="{ liked }"
              :title="liked ? '从我喜欢移除' : '添加到我喜欢'"
              @click="toggleLike"
            >
              <Icon :name="liked ? 'heart-fill' : 'heart'" :size="18" />
            </button>
          </div>
        </div>

        <!-- 右：歌词 -->
        <div ref="bodyRef" class="np-lyrics" :style="lyricStyle">
          <div v-if="!player.currentTrack" class="empty-state">
            <Icon name="lyric" :size="36" />
            <div>播放歌曲后显示歌词</div>
          </div>
          <div v-else-if="loading" class="empty-state"><div class="spinner" /></div>
          <div v-else-if="failed" class="empty-state">
            <Icon name="alert" :size="36" />
            <div>暂无歌词</div>
          </div>
          <template v-else>
            <div class="pad" />
            <div
              v-for="(line, i) in lines"
              :key="i"
              class="line"
              :class="{ active: i === activeIndex }"
              :style="i === activeIndex ? { color: activeColor } : undefined"
              @click="seekTo(line)"
            >
              {{ line.text }}
            </div>
            <div class="pad" />
          </template>
        </div>
      </div>

      <!-- 底部：完整播放控制 -->
      <div class="np-controls">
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
        <div class="ctrl-row">
          <div class="ctrl-left">
            <select class="styled quality" :value="player.quality" title="音质" @change="onQuality">
              <option value="lossless">无损 FLAC</option>
              <option value="exhigh">高品 320k</option>
              <option value="standard">标准 128k</option>
            </select>
          </div>
          <div class="ctrl-center">
            <button class="icon-btn big" title="上一首" @click="player.prev()"><Icon name="prev" :size="22" /></button>
            <button class="play-main" :title="player.playing ? '暂停' : '播放'" @click="player.togglePlay()">
              <div v-if="player.resolving" class="spinner small" />
              <Icon v-else :name="player.playing ? 'pause' : 'play'" :size="22" />
            </button>
            <button class="icon-btn big" title="下一首" @click="player.next()"><Icon name="next" :size="22" /></button>
          </div>
          <div class="ctrl-right">
            <div class="volume">
              <Icon :name="player.volume > 0 ? 'volume' : 'volume-mute'" :size="16" class="vol-icon" />
              <input type="range" min="0" max="1" step="0.01" :value="player.volume" :style="{ '--fill': volFill }" @input="onVolume" />
            </div>
            <button class="icon-btn" :class="{ active: player.queueOpen }" title="播放队列" @click="toggleQueue">
              <Icon name="queue" :size="18" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.now-playing {
  position: fixed;
  inset: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  overflow: hidden;
}
.np-enter-active,
.np-leave-active {
  transition: opacity 0.24s ease, transform 0.24s ease;
}
.np-enter-from {
  opacity: 0;
  transform: translateY(28px);
}
.np-leave-to {
  opacity: 0;
  transform: translateY(28px);
}

.np-bg {
  position: absolute;
  inset: 0;
  z-index: -1;
}
.np-bg img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: blur(70px) brightness(0.32) saturate(1.3);
  transform: scale(1.3);
}
.np-bg-mask {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(11, 13, 18, 0.55), rgba(11, 13, 18, 0.82));
}

.np-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 24px 0;
  flex-shrink: 0;
}
.np-label {
  font-size: 12px;
  letter-spacing: 2px;
  color: var(--text-dim);
}
.collapse {
  width: 36px;
  height: 36px;
}

.np-body {
  flex: 1;
  display: grid;
  grid-template-columns: minmax(300px, 420px) 1fr;
  gap: 56px;
  align-items: center;
  padding: 12px 72px;
  min-height: 0;
}

.np-left {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  min-width: 0;
}
.big-cover-wrap {
  border-radius: 18px;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.6);
  transition: transform 0.4s ease;
  cursor: pointer;
}
.big-cover-wrap.spinning {
  transform: scale(1.02);
}
.big-cover {
  width: min(320px, 26vw);
  height: min(320px, 26vw);
  border-radius: 18px;
  object-fit: cover;
  display: block;
  background: var(--surface-2);
}
.big-cover.placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-faint);
}
.np-title {
  font-size: 22px;
  font-weight: 700;
  text-align: center;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 8px;
}
.np-artist {
  font-size: 14px;
  color: var(--text-dim);
  text-align: center;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.np-tags {
  display: flex;
  align-items: center;
  gap: 8px;
}
.quality-badge {
  color: var(--text-dim);
  background: var(--surface-2);
}
.like.liked {
  color: var(--red);
}
.like.liked:hover {
  color: var(--red);
  background: rgba(255, 107, 107, 0.1);
}

.np-lyrics {
  height: 100%;
  max-height: calc(100vh - 260px);
  overflow-y: auto;
  padding: 0 24px;
  scroll-behavior: smooth;
  mask-image: linear-gradient(180deg, transparent, #000 12%, #000 88%, transparent);
}
.pad {
  height: 42%;
}
.line {
  padding: 10px 14px;
  border-radius: var(--radius-s);
  color: var(--text-faint);
  line-height: 1.6;
  cursor: pointer;
  transition: color 0.2s, background 0.15s;
}
.line:hover {
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-dim);
}
.line.active {
  font-weight: 700;
}

.np-controls {
  flex-shrink: 0;
  padding: 10px 72px 22px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.seek-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.seek-row input[type='range'] {
  flex: 1;
}
.time {
  font-size: 11px;
  color: var(--text-dim);
  width: 38px;
  text-align: center;
  flex-shrink: 0;
}
.ctrl-row {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
}
.ctrl-left {
  display: flex;
  align-items: center;
}
.ctrl-center {
  display: flex;
  align-items: center;
  gap: 22px;
}
.ctrl-right {
  display: flex;
  align-items: center;
  gap: 10px;
  justify-content: flex-end;
}
.icon-btn.big {
  width: 40px;
  height: 40px;
}
.play-main {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #5b8cff, #7a6bff);
  color: #fff;
  box-shadow: 0 6px 24px rgba(91, 140, 255, 0.45);
  transition: transform 0.1s, filter 0.15s;
}
.play-main:hover {
  background: linear-gradient(135deg, #5b8cff, #7a6bff);
  filter: brightness(1.12);
}
.play-main:active {
  transform: scale(0.92);
}
.spinner.small {
  width: 18px;
  height: 18px;
  border-width: 2px;
  border-color: rgba(255, 255, 255, 0.35);
  border-top-color: #fff;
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
  gap: 8px;
}
.vol-icon {
  color: var(--text-dim);
}
.volume input {
  width: 90px;
}
</style>
