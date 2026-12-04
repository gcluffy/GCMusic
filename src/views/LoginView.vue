<script setup lang="ts">
import QrCard from '../components/QrCard.vue'
import { useSessionStore } from '../stores/session'

const store = useSessionStore()
</script>

<template>
  <div>
    <h1 class="title">三平台账号</h1>
    <p class="subtitle">分别扫码登录，登录态互相独立。登录后重启应用无需重新扫码。</p>
    <div class="cards">
      <QrCard platform="netease" title="网易云音乐" accent="#e60026" />
      <QrCard platform="qq" title="QQ音乐" accent="#31c27c" :modes="[{ id: 'wx', label: '微信扫码' }, { id: 'qq', label: 'QQ扫码' }]" />
      <QrCard platform="kugou" title="酷狗音乐" accent="#2ba0e8" />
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
  margin: 0 0 24px;
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 20px;
  max-width: 980px;
}
</style>
