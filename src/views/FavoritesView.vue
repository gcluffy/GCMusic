<script setup lang="ts">
import SongRow from '../components/SongRow.vue'
import Icon from '../components/Icon.vue'
import { useFavoritesStore } from '../stores/favorites'
import { usePlayerStore } from '../stores/player'

const favorites = useFavoritesStore()
const player = usePlayerStore()

function play(index: number) {
  player.playFromSearch(favorites.groups, index)
}

function playAll() {
  if (favorites.groups.length) play(0)
}

async function remove(key: string) {
  await favorites.remove(key)
  player.toast('已从我喜欢移除')
}
</script>

<template>
  <div>
    <div class="head">
      <div>
        <h1 class="page-title">我喜欢</h1>
        <p class="page-sub">共 {{ favorites.groups.length }} 首 · 跨平台收藏，播放时自动选择可用音源</p>
      </div>
      <button v-if="favorites.groups.length" class="primary play-all" @click="playAll">
        <Icon name="play" :size="14" />
        播放全部
      </button>
    </div>

    <div v-if="favorites.groups.length === 0" class="empty-state">
      <Icon name="heart" :size="40" />
      <div>还没有收藏歌曲</div>
      <div class="hint">在搜索或排行榜里点击 ♡ 即可添加到这里</div>
    </div>

    <div v-else class="result-list">
      <SongRow
        v-for="(group, i) in favorites.groups"
        :key="group.key"
        :group="group"
        removable
        @play="play(i)"
        @remove="remove(group.key)"
      />
    </div>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.play-all {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border-radius: 20px;
  padding: 9px 20px;
  margin-top: 4px;
}
.hint {
  font-size: 12px;
  color: var(--text-faint);
}
</style>
