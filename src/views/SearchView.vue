<script setup lang="ts">
import { useSearchStore } from '../stores/search'
import { usePlayerStore } from '../stores/player'
import { PLATFORM_NAMES, PLATFORM_COLORS, type Platform, type SongGroup } from '../types'

const search = useSearchStore()
const player = usePlayerStore()

function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function coverOf(group: SongGroup): string | null {
  const url = group.candidates.find((t) => t.cover)?.cover
  return url ? url.replace(/^http:\/\//, 'https://') : null
}

function platformsOf(group: SongGroup): Platform[] {
  return [...new Set(group.candidates.map((t) => t.platform))]
}

function isCurrent(group: SongGroup): boolean {
  return player.currentGroup?.key === group.key
}

function play(index: number) {
  player.playFromSearch(search.groups, index)
}
</script>

<template>
  <div>
    <h1 class="title">聚合搜索</h1>
    <p class="subtitle">同时搜索三个平台，自动合并同一首歌；播放时优先已登录平台，失败自动换源。</p>

    <form class="search-bar" @submit.prevent="search.search()">
      <input
        v-model="search.keyword"
        type="text"
        placeholder="搜索歌曲 / 歌手，如：晴天 周杰伦"
        spellcheck="false"
      />
      <button class="primary" type="submit" :disabled="search.searching">
        {{ search.searching ? '搜索中…' : '搜索' }}
      </button>
    </form>

    <div v-if="Object.keys(search.errors).length" class="errors">
      <span v-for="(msg, p) in search.errors" :key="p" class="error-chip">
        {{ PLATFORM_NAMES[p as Platform] }}：{{ msg }}
      </span>
    </div>

    <div v-if="search.searched && !search.searching && search.groups.length === 0" class="empty">
      没有找到相关歌曲，换个关键词试试。
    </div>

    <div v-if="search.groups.length" class="result-list">
      <div
        v-for="(group, i) in search.groups"
        :key="group.key"
        class="row"
        :class="{ current: isCurrent(group) }"
        @dblclick="play(i)"
      >
        <button class="play-btn" :title="isCurrent(group) ? '正在播放' : '播放'" @click="play(i)">
          <span v-if="isCurrent(group) && player.playing">❚❚</span>
          <span v-else>▶</span>
        </button>
        <img v-if="coverOf(group)" class="cover" :src="coverOf(group)!" alt="" loading="lazy" />
        <div v-else class="cover cover-placeholder">♪</div>
        <div class="meta">
          <div class="name-line">
            <span class="name">{{ group.candidates[0].name }}</span>
            <span v-if="group.candidates[0].vipOnly" class="vip-tag">VIP</span>
          </div>
          <div class="artists">{{ group.candidates[0].artists.join(' / ') }}</div>
        </div>
        <div class="album">{{ group.candidates[0].album }}</div>
        <div class="badges">
          <span
            v-for="p in platformsOf(group)"
            :key="p"
            class="badge"
            :style="{ color: PLATFORM_COLORS[p], borderColor: PLATFORM_COLORS[p] + '55' }"
          >
            {{ PLATFORM_NAMES[p] }}
          </span>
        </div>
        <div class="duration">{{ fmtDuration(group.candidates[0].durationMs) }}</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.title {
  font-size: 22px;
  margin: 0 0 6px;
}

.subtitle {
  color: var(--text-dim);
  margin: 0 0 20px;
}

.search-bar {
  display: flex;
  gap: 10px;
  max-width: 640px;
  margin-bottom: 16px;
}

.search-bar input {
  flex: 1;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px 14px;
  color: var(--text);
  font-size: 14px;
  outline: none;
}

.search-bar input:focus {
  border-color: var(--accent);
}

.errors {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.error-chip {
  font-size: 12px;
  color: var(--yellow);
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 4px 10px;
}

.empty {
  color: var(--text-dim);
  padding: 40px 0;
  text-align: center;
}

.result-list {
  display: flex;
  flex-direction: column;
}

.row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 10px;
  border-radius: 8px;
  cursor: default;
}

.row:hover {
  background: var(--bg-hover);
}

.row.current {
  background: var(--bg-card);
}

.row.current .name {
  color: var(--accent);
}

.play-btn {
  width: 32px;
  height: 32px;
  padding: 0;
  border-radius: 50%;
  flex-shrink: 0;
  font-size: 11px;
  background: transparent;
  border: 1px solid var(--border);
  color: var(--text-dim);
}

.play-btn:hover {
  color: #fff;
  background: var(--accent);
  border-color: var(--accent);
}

.cover {
  width: 40px;
  height: 40px;
  border-radius: 6px;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--bg-card);
}

.cover-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-dim);
}

.meta {
  width: 32%;
  min-width: 0;
}

.name-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.name {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.vip-tag {
  flex-shrink: 0;
  font-size: 10px;
  color: var(--yellow);
  border: 1px solid var(--yellow);
  border-radius: 4px;
  padding: 0 4px;
  line-height: 14px;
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
  flex: 1;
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
  flex-shrink: 0;
}

.badge {
  font-size: 11px;
  border: 1px solid;
  border-radius: 4px;
  padding: 1px 6px;
}

.duration {
  width: 44px;
  text-align: right;
  font-size: 12px;
  color: var(--text-dim);
  flex-shrink: 0;
}
</style>
