<script setup lang="ts">
import { onMounted, ref } from 'vue'
import SongRow from '../components/SongRow.vue'
import Icon from '../components/Icon.vue'
import { usePlayerStore } from '../stores/player'
import { PLATFORM_NAMES, type ChartInfo, type Platform, type SongGroup } from '../types'

const player = usePlayerStore()

const platform = ref<Platform>('kugou')
const charts = ref<ChartInfo[]>([])
const chartId = ref('')
const groups = ref<SongGroup[]>([])
const loadingCharts = ref(false)
const loadingSongs = ref(false)
const error = ref('')

const chartsCache = new Map<Platform, ChartInfo[]>()
let songsToken = 0

async function loadCharts(p: Platform) {
  loadingCharts.value = true
  error.value = ''
  try {
    let list = chartsCache.get(p)
    if (!list) {
      list = await window.gcmusic.chartsList(p)
      if (list.length) chartsCache.set(p, list)
    }
    if (platform.value !== p) return
    charts.value = list
    if (!list.some((c) => c.id === chartId.value)) {
      chartId.value = list[0]?.id ?? ''
    }
    if (chartId.value) await loadSongs()
    else {
      groups.value = []
      error.value = '该平台榜单暂不可用'
    }
  } catch (e: any) {
    error.value = e?.message ?? '榜单加载失败'
  } finally {
    loadingCharts.value = false
  }
}

async function loadSongs() {
  const token = ++songsToken
  loadingSongs.value = true
  error.value = ''
  try {
    const list = await window.gcmusic.chartsSongs(platform.value, chartId.value)
    if (token !== songsToken) return
    groups.value = list
    if (!list.length) error.value = '榜单为空或加载失败'
  } catch (e: any) {
    if (token === songsToken) error.value = e?.message ?? '榜单加载失败'
  } finally {
    if (token === songsToken) loadingSongs.value = false
  }
}

function switchPlatform(p: Platform) {
  if (platform.value === p) return
  platform.value = p
  chartId.value = ''
  groups.value = []
  void loadCharts(p)
}

function onChartChange(e: Event) {
  chartId.value = (e.target as HTMLSelectElement).value
  void loadSongs()
}

function play(index: number) {
  player.playFromSearch(groups.value, index)
}

function playAll() {
  if (groups.value.length) play(0)
}

onMounted(() => void loadCharts(platform.value))
</script>

<template>
  <div>
    <h1 class="page-title">排行榜</h1>
    <p class="page-sub">各平台实时榜单 Top 50，点击播放整榜，♡ 收藏到我喜欢。</p>

    <div class="toolbar">
      <div class="seg">
        <button
          v-for="p in (['kugou', 'qq', 'netease'] as Platform[])"
          :key="p"
          :class="{ active: platform === p }"
          @click="switchPlatform(p)"
        >
          {{ PLATFORM_NAMES[p] }}
        </button>
      </div>
      <select class="field styled chart-select" :value="chartId" :disabled="loadingCharts || !charts.length" @change="onChartChange">
        <option v-for="c in charts" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>
      <button v-if="groups.length" class="primary play-all" @click="playAll">
        <Icon name="play" :size="14" />
        播放全部
      </button>
    </div>

    <div v-if="error && !loadingSongs" class="error-chip">
      <Icon name="alert" :size="13" />
      {{ error }}
      <button class="ghost retry" @click="loadCharts(platform)">重试</button>
    </div>

    <div v-if="loadingCharts || loadingSongs" class="skeletons">
      <div v-for="i in 8" :key="i" class="skeleton-row" />
    </div>

    <div v-else-if="groups.length" class="result-list">
      <SongRow
        v-for="(group, i) in groups"
        :key="group.key"
        :group="group"
        :rank="i + 1"
        @play="play(i)"
      />
    </div>
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
  flex-wrap: wrap;
}
.chart-select {
  width: 220px;
}
.play-all {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border-radius: 20px;
  padding: 8px 18px;
  margin-left: auto;
}
.error-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--yellow);
  background: color-mix(in srgb, var(--yellow) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--yellow) 25%, transparent);
  border-radius: 6px;
  padding: 5px 12px;
  margin-bottom: 14px;
}
.retry {
  padding: 2px 10px;
  font-size: 12px;
}
</style>
