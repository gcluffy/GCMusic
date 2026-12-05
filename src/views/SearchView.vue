<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import SongRow from '../components/SongRow.vue'
import Icon from '../components/Icon.vue'
import { useSearchStore } from '../stores/search'
import { usePlayerStore } from '../stores/player'
import { PLATFORM_NAMES, type Platform } from '../types'

const search = useSearchStore()
const player = usePlayerStore()
const wrapRef = ref<HTMLElement | null>(null)

function play(index: number) {
  player.playFromSearch(search.groups, index)
}
function submit() {
  void search.search()
}
function pick(h: string) {
  if (search.managing) return
  search.keyword = h
  void search.search()
}
function clearAll() {
  search.clearHistory()
  player.toast('已清空搜索历史')
}
function closePanel() {
  search.historyOpen = false
  search.managing = false
}
function onDocDown(e: MouseEvent) {
  if (wrapRef.value && !wrapRef.value.contains(e.target as Node)) closePanel()
}
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && search.historyOpen) closePanel()
}
onMounted(() => {
  document.addEventListener('mousedown', onDocDown)
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocDown)
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="search-page">
    <header class="search-hero">
      <h1 class="page-title">搜索</h1>
      <p class="page-sub">同时搜索三个平台，自动合并同一首歌；播放优先已登录平台，失败自动换源。</p>
    </header>

    <div ref="wrapRef" class="search-wrap">
      <form class="search-bar" @submit.prevent="submit">
        <Icon name="search" :size="17" class="search-icon" />
        <input
          v-model="search.keyword"
          type="text"
          placeholder="搜索歌曲 / 歌手，如：晴天 周杰伦"
          spellcheck="false"
          @focus="search.historyOpen = true"
        />
        <button v-if="search.keyword" type="button" class="clear-btn" title="清空输入" @click="search.keyword = ''">
          <Icon name="close" :size="14" />
        </button>
        <button class="go-btn" type="submit" :disabled="search.searching" :title="search.searching ? '搜索中…' : '搜索'">
          <div v-if="search.searching" class="spinner small" />
          <Icon v-else name="search" :size="16" />
        </button>
      </form>

      <Transition name="hist">
        <div v-if="search.historyOpen" class="history-panel">
          <div class="hist-head">
            <span class="hist-title"><Icon name="clock" :size="14" /> 搜索历史</span>
            <div class="hist-actions">
              <template v-if="search.managing">
                <button type="button" class="hist-btn danger" title="一键清空全部历史" @click="clearAll">
                  <Icon name="trash" :size="13" /> 清空
                </button>
                <button type="button" class="hist-btn" @click="search.managing = false">
                  <Icon name="check" :size="13" /> 完成
                </button>
              </template>
              <button v-else type="button" class="hist-btn" :disabled="!search.history.length" @click="search.managing = true">
                <Icon name="settings" :size="13" /> 管理
              </button>
            </div>
          </div>
          <div v-if="!search.history.length" class="hist-empty">暂无搜索历史</div>
          <div v-else class="hist-chips">
            <button
              v-for="h in search.history"
              :key="h"
              type="button"
              class="hist-chip"
              :class="{ managing: search.managing }"
              :title="search.managing ? '点右上角 × 删除' : h"
              @click="pick(h)"
            >
              <span class="chip-text">{{ h }}</span>
              <span v-if="search.managing" class="chip-x" title="删除该记录" @click.stop="search.removeHistory(h)">
                <Icon name="close" :size="10" />
              </span>
            </button>
          </div>
        </div>
      </Transition>
    </div>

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
        <SongRow v-for="(group, i) in search.groups" :key="group.key" :group="group" @play="play(i)" />
      </div>
    </template>

    <div v-else class="empty-state">
      <Icon name="music" :size="40" />
      <div>输入关键词，一次搜遍网易云 / QQ音乐 / 酷狗</div>
    </div>
  </div>
</template>

<style scoped>
.search-page {
  width: 100%;
  max-width: 1040px;
  margin: 0 auto;
}
.search-hero {
  text-align: center;
  margin-bottom: 20px;
}
.search-hero .page-title {
  margin-bottom: 6px;
}
.search-hero .page-sub {
  margin: 0 auto;
  max-width: 560px;
}

.search-wrap {
  position: relative;
  max-width: 640px;
  margin: 0 auto 22px;
}
.search-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 48px;
  padding: 0 6px 0 18px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 999px;
  box-shadow: 0 2px 10px rgba(31, 41, 55, 0.05);
  transition: border-color 0.15s, box-shadow 0.15s;
}
.search-bar:focus-within {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft), 0 2px 10px rgba(31, 41, 55, 0.05);
}
.search-icon {
  color: var(--text-faint);
  flex-shrink: 0;
}
.search-bar input {
  flex: 1;
  min-width: 0;
  background: transparent;
  border: none;
  outline: none;
  padding: 0;
  color: var(--text);
  font-size: 14px;
  font-family: inherit;
}
.search-bar input::placeholder {
  color: var(--text-faint);
}
.clear-btn {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  color: var(--text-faint);
  flex-shrink: 0;
}
.clear-btn:hover {
  background: var(--surface-2);
  color: var(--text-dim);
}
.go-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #5b8cff, #7a6bff);
  color: #fff;
  box-shadow: 0 3px 10px rgba(91, 140, 255, 0.35);
  transition: filter 0.15s, transform 0.1s;
}
.go-btn:hover:not(:disabled) {
  filter: brightness(1.1);
}
.go-btn:active:not(:disabled) {
  transform: scale(0.92);
}
.go-btn:disabled {
  opacity: 0.7;
}
.go-btn .spinner.small {
  width: 15px;
  height: 15px;
  border-width: 2px;
  border-color: rgba(255, 255, 255, 0.35);
  border-top-color: #fff;
}

.history-panel {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  right: 0;
  z-index: 25;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-l);
  box-shadow: var(--shadow-pop);
  padding: 14px 16px;
  max-height: 320px;
  overflow-y: auto;
}
.hist-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.hist-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-dim);
  font-weight: 600;
}
.hist-actions {
  display: flex;
  gap: 6px;
}
.hist-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--text-dim);
  background: var(--surface-2);
  border-radius: 999px;
  padding: 4px 12px;
  transition: background 0.15s, color 0.15s;
}
.hist-btn:hover:not(:disabled) {
  background: var(--surface-3);
  color: var(--text);
}
.hist-btn:disabled {
  opacity: 0.5;
}
.hist-btn.danger {
  color: var(--red);
  background: color-mix(in srgb, var(--red) 9%, transparent);
}
.hist-btn.danger:hover {
  background: color-mix(in srgb, var(--red) 16%, transparent);
}
.hist-empty {
  font-size: 12px;
  color: var(--text-faint);
  text-align: center;
  padding: 14px 0;
}
.hist-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 6px 6px 2px;
}
.hist-chip {
  position: relative;
  max-width: 100%;
  background: var(--surface-2);
  border-radius: 999px;
  padding: 6px 14px;
  font-size: 13px;
  color: var(--text-dim);
  transition: background 0.15s, color 0.15s;
}
.hist-chip:hover {
  background: var(--surface-3);
  color: var(--text);
}
.hist-chip.managing {
  padding-right: 20px;
}
.chip-text {
  display: block;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chip-x {
  position: absolute;
  top: -6px;
  right: -6px;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--text-dim);
  box-shadow: 0 1px 4px rgba(31, 41, 55, 0.12);
  transition: background 0.15s, color 0.15s;
}
.chip-x:hover {
  background: var(--red);
  border-color: var(--red);
  color: #fff;
}
.hist-enter-active,
.hist-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}
.hist-enter-from,
.hist-leave-to {
  opacity: 0;
  transform: translateY(-6px);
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
.list-head span:nth-child(5) {
  min-width: 128px;
}
.list-head span:nth-child(7) {
  min-width: 66px;
}
</style>
