<script setup lang="ts">
import SongRow from '../components/SongRow.vue'
import Icon from '../components/Icon.vue'
import { useSearchStore } from '../stores/search'
import { usePlayerStore } from '../stores/player'
import { PLATFORM_NAMES, type Platform } from '../types'

const search = useSearchStore()
const player = usePlayerStore()

function play(index: number) {
  player.playFromSearch(search.groups, index)
}
</script>

<template>
  <div>
    <h1 class="page-title">搜索</h1>
    <p class="page-sub">同时搜索三个平台，自动合并同一首歌；播放优先已登录平台，失败自动换源。</p>

    <form class="search-bar" @submit.prevent="search.search()">
      <div class="search-input">
        <Icon name="search" :size="16" class="search-icon" />
        <input
          v-model="search.keyword"
          type="text"
          placeholder="搜索歌曲 / 歌手，如：晴天 周杰伦"
          spellcheck="false"
        />
      </div>
      <button class="primary" type="submit" :disabled="search.searching">
        {{ search.searching ? '搜索中…' : '搜索' }}
      </button>
    </form>

    <div v-if="Object.keys(search.errors).length" class="errors">
      <span v-for="(msg, p) in search.errors" :key="p" class="error-chip">
        <Icon name="alert" :size="13" />
        {{ PLATFORM_NAMES[p as Platform] }}：{{ msg }}
      </span>
    </div>

    <div v-if="search.searching" class="skeletons">
      <div v-for="i in 6" :key="i" class="skeleton-row" />
    </div>

    <template v-else-if="search.searched">
      <div v-if="search.groups.length === 0" class="empty-state">
        <Icon name="search" :size="36" />
        <div>没有找到相关歌曲，换个关键词试试</div>
      </div>
      <div v-else class="result-list">
        <div class="list-head">
          <span />
          <span />
          <span>歌曲</span>
          <span>专辑</span>
          <span>来源</span>
          <span class="right">时长</span>
          <span />
        </div>
        <SongRow
          v-for="(group, i) in search.groups"
          :key="group.key"
          :group="group"
          @play="play(i)"
        />
      </div>
    </template>

    <div v-else class="empty-state">
      <Icon name="music" :size="40" />
      <div>输入关键词，一次搜遍网易云 / QQ音乐 / 酷狗</div>
    </div>
  </div>
</template>

<style scoped>
.search-bar {
  display: flex;
  gap: 10px;
  max-width: 640px;
  margin-bottom: 18px;
}

.search-input {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-s);
  padding: 0 12px;
  transition: border-color 0.15s;
}
.search-input:focus-within {
  border-color: var(--accent);
}
.search-icon {
  color: var(--text-faint);
  flex-shrink: 0;
}
.search-input input {
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  padding: 10px 0;
  color: var(--text);
  font-size: 14px;
  font-family: inherit;
}
.search-input input::placeholder {
  color: var(--text-faint);
}

.errors {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
.error-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--yellow);
  background: color-mix(in srgb, var(--yellow) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--yellow) 25%, transparent);
  border-radius: 6px;
  padding: 4px 10px;
}

.list-head {
  display: grid;
  grid-template-columns: 40px 44px minmax(180px, 2fr) minmax(90px, 1fr) auto 52px auto;
  gap: 12px;
  padding: 0 10px 8px;
  font-size: 11px;
  color: var(--text-faint);
  border-bottom: 1px solid var(--border-soft);
  margin-bottom: 6px;
}
.list-head .right {
  text-align: right;
}
/* 表头“来源/操作”列宽与行内徽章近似对齐 */
.list-head span:nth-child(5) {
  min-width: 128px;
}
.list-head span:nth-child(7) {
  min-width: 66px;
}
</style>
