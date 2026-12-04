<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { toRaw } from 'vue'
import Icon from './Icon.vue'
import { usePlayerStore } from '../stores/player'
import { useSettingsStore } from '../stores/settings'
import type { LyricLine } from '../types'

const player = usePlayerStore()
const settings = useSettingsStore()

const lines = ref<LyricLine[]>([])
const loading = ref(false)
const failed = ref(false)
const bodyRef = ref<HTMLElement | null>(null)
let fetchToken = 0

/** 解析 LRC：一行可含多个时间戳；忽略元数据行 */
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
  return {
    fontSize: `${l?.fontSize ?? 16}px`,
    fontFamily: l?.fontFamily || undefined
  }
})

const activeColor = computed(() => settings.settings?.lyric.color ?? '#e8ebf4')

function seekTo(line: LyricLine) {
  player.seek(line.time)
}
</script>

<template>
  <Transition name="slide">
    <div v-if="player.lyricsOpen" class="lyrics-drawer">
      <div class="drawer-head">
        <span class="drawer-title">歌词</span>
        <button class="icon-btn" title="关闭" @click="player.lyricsOpen = false">
          <Icon name="close" :size="16" />
        </button>
      </div>
      <div ref="bodyRef" class="drawer-body" :style="lyricStyle">
        <div v-if="!player.currentTrack" class="empty-state">
          <Icon name="lyric" :size="32" />
          <div>播放歌曲后显示歌词</div>
        </div>
        <div v-else-if="loading" class="empty-state"><div class="spinner" /></div>
        <div v-else-if="failed" class="empty-state">
          <Icon name="alert" :size="32" />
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
  </Transition>
</template>

<style scoped>
.lyrics-drawer {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 84px;
  width: 360px;
  background: var(--surface);
  border-left: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  z-index: 20;
  box-shadow: -12px 0 32px rgba(0, 0, 0, 0.45);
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
  flex-shrink: 0;
}
.drawer-title {
  font-weight: 700;
  font-size: 14px;
}

.drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 0 20px;
  scroll-behavior: smooth;
}
.pad {
  height: 45%;
}
.line {
  padding: 9px 10px;
  border-radius: var(--radius-s);
  color: var(--text-faint);
  line-height: 1.55;
  cursor: pointer;
  transition: color 0.2s, background 0.15s;
}
.line:hover {
  background: var(--surface-2);
  color: var(--text-dim);
}
.line.active {
  font-weight: 700;
}
</style>
