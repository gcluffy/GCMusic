<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { useSessionStore } from '../stores/session'
import type { Platform, QrSession } from '../types'

const props = defineProps<{
  platform: Platform
  title: string
  accent: string
  modes?: { id: string; label: string }[]
}>()

const store = useSessionStore()

type CardState = 'idle' | 'loading' | 'waiting' | 'scanned' | 'success' | 'expired' | 'refused' | 'error'

const state = ref<CardState>('idle')
const message = ref('')
const qr = ref<QrSession | null>(null)
const mode = ref(props.modes?.[0]?.id)
let runId = 0

const snapshot = computed(() => store.sessions[props.platform])
const loggedIn = computed(() => snapshot.value.valid && state.value !== 'success' ? true : state.value === 'success')

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

async function start() {
  const id = ++runId
  state.value = 'loading'
  message.value = ''
  qr.value = null
  try {
    const session = await window.gcmusic.createQr(props.platform, mode.value)
    if (id !== runId) return
    qr.value = session
    state.value = 'waiting'
    while (id === runId) {
      let result
      try {
        result = await window.gcmusic.pollQr(props.platform, session)
      } catch (err: any) {
        if (id !== runId) return
        state.value = 'error'
        message.value = err?.message ?? '网络请求失败'
        return
      }
      if (id !== runId) return
      message.value = result.message ?? ''
      switch (result.status) {
        case 'waiting':
          state.value = 'waiting'
          // 微信通道是长轮询（服务端挂起约30s），无需额外等待
          if (!(props.platform === 'qq' && session.mode === 'wx')) await delay(2000)
          break
        case 'scanned':
          state.value = 'scanned'
          await delay(1200)
          break
        case 'success':
          state.value = 'success'
          store.setUser(props.platform, result.user ?? null)
          await delay(1600)
          if (id === runId) state.value = 'idle'
          return
        case 'expired':
          state.value = 'expired'
          return
        case 'refused':
          state.value = 'refused'
          return
      }
    }
  } catch (err: any) {
    if (id !== runId) return
    state.value = 'error'
    message.value = err?.message ?? '二维码获取失败'
  }
}

function stop() {
  runId++
}

function switchMode(id: string) {
  if (mode.value === id) return
  mode.value = id
  stop()
  void start()
}

async function logout() {
  stop()
  state.value = 'idle'
  await store.logout(props.platform)
  void start()
}

function relogin() {
  stop()
  state.value = 'idle'
  void start()
}

watch(
  () => store.loaded,
  (loaded) => {
    if (loaded && !snapshot.value.valid && state.value === 'idle') void start()
  }
)

onMounted(() => {
  if (store.loaded && !snapshot.value.valid) void start()
})

onBeforeUnmount(stop)
</script>

<template>
  <div class="card" :style="{ '--card-accent': accent }">
    <div class="card-head">
      <span class="dot"></span>
      <span class="card-title">{{ title }}</span>
      <span v-if="snapshot.valid" class="badge ok">已登录</span>
      <span v-else-if="snapshot.hasSession" class="badge warn">登录失效</span>
    </div>

    <!-- 已登录：账号信息 -->
    <div v-if="snapshot.valid && state !== 'success'" class="account">
      <img v-if="snapshot.user?.avatarUrl" :src="snapshot.user.avatarUrl" class="avatar" alt="" />
      <div v-else class="avatar placeholder">{{ (snapshot.user?.nickname ?? '用')[0] }}</div>
      <div class="account-name">{{ snapshot.user?.nickname ?? `UID ${snapshot.user?.userId ?? ''}` }}</div>
      <div v-if="snapshot.user?.vipLabel" class="vip">{{ snapshot.user.vipLabel }}</div>
      <div v-else-if="snapshot.user?.vip" class="vip">VIP</div>
      <div class="account-actions">
        <button class="ghost" @click="relogin">重新登录</button>
        <button class="ghost" @click="logout">退出</button>
      </div>
    </div>

    <!-- 未登录：扫码流程 -->
    <div v-else class="qr-area">
      <div v-if="modes" class="modes">
        <button
          v-for="m in modes"
          :key="m.id"
          class="mode-btn"
          :class="{ active: mode === m.id }"
          @click="switchMode(m.id)"
        >
          {{ m.label }}
        </button>
      </div>

      <div class="qr-box">
        <div v-if="state === 'loading' || state === 'idle'" class="qr-placeholder">加载中…</div>
        <template v-else-if="qr">
          <img :src="qr.qrDataUrl" class="qr-img" :class="{ dim: state !== 'waiting' && state !== 'scanned' }" alt="登录二维码" />
          <div v-if="state === 'scanned'" class="qr-overlay">
            <div class="overlay-icon"><Icon name="phone" :size="30" /></div>
            <div>已扫码</div>
            <div class="overlay-sub">请在手机上确认登录</div>
          </div>
          <div v-else-if="state === 'success'" class="qr-overlay">
            <div class="overlay-icon ok"><Icon name="check" :size="30" /></div>
            <div>登录成功</div>
          </div>
          <div v-else-if="state === 'expired' || state === 'refused' || state === 'error'" class="qr-overlay">
            <div class="overlay-icon warn">
              <Icon :name="state === 'refused' ? 'ban' : 'alert'" :size="30" />
            </div>
            <div>{{ state === 'expired' ? '二维码已过期' : state === 'refused' ? '已取消登录' : '出错了' }}</div>
            <button class="primary" @click="start">刷新二维码</button>
          </div>
        </template>
        <div v-else class="qr-placeholder">
          <div>{{ message || '二维码获取失败' }}</div>
          <button class="primary" @click="start">重试</button>
        </div>
      </div>

      <div class="hint">
        <template v-if="state === 'waiting'">
          请使用{{ platform === 'netease' ? '网易云音乐' : platform === 'kugou' ? '酷狗音乐' : mode === 'qq' ? 'QQ' : '微信' }}App 扫码
        </template>
        <template v-else-if="message">{{ message }}</template>
        <template v-else>&nbsp;</template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-m);
  padding: 18px;
  display: flex;
  flex-direction: column;
}

.card-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 16px;
}

.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--card-accent);
}

.card-title {
  font-weight: 600;
  font-size: 15px;
}

.badge {
  margin-left: auto;
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 10px;
}

.badge.ok {
  background: rgba(62, 207, 142, 0.15);
  color: var(--green);
}

.badge.warn {
  background: rgba(245, 197, 66, 0.15);
  color: var(--yellow);
}

.qr-area {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.modes {
  display: flex;
  gap: 6px;
}

.mode-btn {
  padding: 5px 12px;
  font-size: 12px;
  border-radius: 14px;
  background: transparent;
  border: 1px solid var(--border);
  color: var(--text-dim);
}

.mode-btn.active {
  border-color: var(--card-accent);
  color: var(--text);
}

.qr-box {
  position: relative;
  width: 220px;
  height: 220px;
  border-radius: 10px;
  overflow: hidden;
  background: #fff;
  border: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
}

.qr-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.qr-img.dim {
  filter: blur(3px);
  opacity: 0.35;
}

.qr-placeholder {
  color: #666;
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: center;
  padding: 12px;
  text-align: center;
}

.qr-overlay {
  position: absolute;
  inset: 0;
  background: rgba(255, 255, 255, 0.92);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--text);
}

.overlay-icon {
  color: var(--text);
  line-height: 0;
}
.overlay-icon.ok {
  color: var(--green);
}
.overlay-icon.warn {
  color: var(--yellow);
}

.overlay-sub {
  font-size: 12px;
  color: var(--text-dim);
}

.hint {
  font-size: 12px;
  color: var(--text-dim);
  min-height: 18px;
  text-align: center;
}

.account {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 24px 0 12px;
}

.avatar {
  width: 72px;
  height: 72px;
  border-radius: 50%;
  object-fit: cover;
}

.avatar.placeholder {
  background: var(--bg-hover);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26px;
  color: var(--text-dim);
}

.account-name {
  font-weight: 600;
}

.vip {
  font-size: 11px;
  color: var(--yellow);
  border: 1px solid rgba(245, 197, 66, 0.4);
  padding: 2px 10px;
  border-radius: 10px;
}

.account-actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}
</style>
