<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import QrCard from './QrCard.vue'
import Icon from './Icon.vue'

const emit = defineEmits<{ close: [] }>()

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal login-modal">
      <div class="modal-head">
        <span class="modal-title">登录</span>
        <button class="icon-btn" title="关闭" @click="emit('close')"><Icon name="close" :size="16" /></button>
      </div>
      <div class="modal-body">
        <p class="login-sub">可只登录其中一家或两家；登录态互相独立，重启应用无需重新扫码。</p>
        <div class="cards">
          <QrCard platform="netease" title="网易云音乐" accent="#e60026" />
          <QrCard
            platform="qq"
            title="QQ音乐"
            accent="#31c27c"
            :modes="[{ id: 'wx', label: '微信扫码' }, { id: 'qq', label: 'QQ扫码' }]"
          />
          <QrCard platform="kugou" title="酷狗音乐" accent="#2ba0e8" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.login-modal {
  width: 960px;
  max-width: calc(100vw - 60px);
}
.login-sub {
  color: var(--text-dim);
  font-size: 13px;
  margin: 0 0 18px;
}
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 16px;
}
</style>
