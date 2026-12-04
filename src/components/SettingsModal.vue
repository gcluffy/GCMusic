<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import Icon from './Icon.vue'
import { useSettingsStore } from '../stores/settings'
import { usePlayerStore } from '../stores/player'
import { HOTKEY_LABELS, type HotkeyAction } from '../types'

const emit = defineEmits<{ close: [] }>()
const settings = useSettingsStore()
const player = usePlayerStore()

const s = computed(() => settings.settings!)

/* ---------- 快捷键录制 ---------- */
const capturing = ref<HotkeyAction | null>(null)

const MEDIA_MAP: Record<string, string> = {
  MediaPlayPause: 'MediaPlayPause',
  MediaStop: 'MediaStop',
  MediaTrackNext: 'MediaNextTrack',
  MediaTrackPrevious: 'MediaPreviousTrack',
  AudioVolumeUp: 'VolumeUp',
  AudioVolumeDown: 'VolumeDown',
  AudioVolumeMute: 'VolumeMute'
}

const NAMED_KEYS = new Set([
  'Enter', 'Tab', 'Backspace', 'Delete', 'Insert', 'Home', 'End',
  'PageUp', 'PageDown', 'CapsLock', 'NumLock', 'ScrollLock', 'Pause'
])

function buildAccelerator(e: KeyboardEvent): string | null {
  let k = e.key
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(k)) return null
  const mods: string[] = []
  if (e.ctrlKey) mods.push('Ctrl')
  if (e.altKey) mods.push('Alt')
  if (e.shiftKey) mods.push('Shift')
  if (e.metaKey) mods.push('Super')

  if (MEDIA_MAP[k]) return MEDIA_MAP[k]
  if (k === ' ') k = 'Space'
  else if (k.startsWith('Arrow')) k = k.slice(5)
  else if (/^F\d{1,2}$/.test(k)) {
    /* 功能键原样 */
  } else if (NAMED_KEYS.has(k)) {
    /* 原样 */
  } else if (k.length === 1) {
    k = k.toUpperCase()
    // 普通字母/数字必须带修饰键，避免全局劫持正常输入
    if (!mods.length) {
      player.toast('字母 / 数字键请搭配 Ctrl、Alt 或 Shift 使用')
      return null
    }
  } else {
    player.toast('暂不支持该按键')
    return null
  }
  return [...mods, k].join('+')
}

function onKeydown(e: KeyboardEvent) {
  if (capturing.value) {
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'Escape') {
      capturing.value = null
      return
    }
    const acc = buildAccelerator(e)
    if (!acc) return
    const binding = s.value.hotkeys.find((h) => h.action === capturing.value)
    if (binding) {
      const conflict = s.value.hotkeys.find((h) => h !== binding && h.accelerator === acc)
      if (conflict) {
        player.toast(`与「${HOTKEY_LABELS[conflict.action]}」冲突，请换一个`)
        return
      }
      binding.accelerator = acc
      void settings.save()
    }
    capturing.value = null
    return
  }
  if (e.key === 'Escape') emit('close')
}

window.addEventListener('keydown', onKeydown, true)
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown, true))

const ACCEL_NAMES: Record<string, string> = {
  MediaPlayPause: '媒体播放/暂停键',
  MediaStop: '媒体停止键',
  MediaNextTrack: '媒体下一首键',
  MediaPreviousTrack: '媒体上一首键',
  VolumeUp: '音量 +',
  VolumeDown: '音量 -',
  VolumeMute: '静音键',
  Space: '空格'
}

function fmtAccel(acc: string, double: boolean): string {
  if (!acc) return '未设置'
  const base = ACCEL_NAMES[acc] ?? acc
  return double ? `${base} · 双击` : base
}

function clearHotkey(action: HotkeyAction) {
  const b = s.value.hotkeys.find((h) => h.action === action)
  if (b) {
    b.accelerator = ''
    void settings.save()
  }
}

function toggleDouble(action: HotkeyAction, e: Event) {
  const b = s.value.hotkeys.find((h) => h.action === action)
  if (b) {
    b.double = (e.target as HTMLInputElement).checked
    void settings.save()
  }
}

/* ---------- 其余设置 ---------- */
function setCloseAction(v: 'exit' | 'tray') {
  s.value.closeAction = v
  void settings.save()
}

function saveProxy() {
  void settings.save()
}

function setLyricSize(e: Event) {
  s.value.lyric.fontSize = Number((e.target as HTMLInputElement).value)
}
function commitLyric() {
  void settings.save()
}
function setLyricColor(e: Event) {
  s.value.lyric.color = (e.target as HTMLInputElement).value
  void settings.save()
}
function setLyricFont(e: Event) {
  s.value.lyric.fontFamily = (e.target as HTMLSelectElement).value
  void settings.save()
}

const sizeFill = computed(() => `${((s.value.lyric.fontSize - 12) / 18) * 100}%`)

const FONTS = [
  { value: '', label: '默认字体' },
  { value: 'Microsoft YaHei', label: '微软雅黑' },
  { value: 'SimHei', label: '黑体' },
  { value: 'SimSun', label: '宋体' },
  { value: 'KaiTi', label: '楷体' },
  { value: 'Segoe UI', label: 'Segoe UI' }
]
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal settings-modal">
      <div class="modal-head">
        <span class="modal-title">设置</span>
        <button class="icon-btn" title="关闭" @click="emit('close')"><Icon name="close" :size="16" /></button>
      </div>
      <div class="modal-body" v-if="settings.settings">
        <!-- 快捷键 -->
        <section>
          <h3><Icon name="keyboard" :size="15" /> 全局快捷键</h3>
          <div v-for="h in s.hotkeys" :key="h.action" class="hotkey-row">
            <span class="hk-label">{{ HOTKEY_LABELS[h.action] }}</span>
            <button
              class="ghost hk-capture"
              :class="{ capturing: capturing === h.action }"
              @click="capturing = capturing === h.action ? null : h.action"
            >
              {{ capturing === h.action ? '按下按键…（Esc 取消）' : fmtAccel(h.accelerator, h.double) }}
            </button>
            <label class="hk-double" title="450ms 内按两次才触发">
              <input type="checkbox" class="switch mini" :checked="h.double" @change="toggleDouble(h.action, $event)" />
              双击
            </label>
            <button class="icon-btn danger" title="禁用该快捷键" @click="clearHotkey(h.action)">
              <Icon name="close" :size="14" />
            </button>
          </div>
          <p class="note">全局生效（应用最小化时也可用）。点击按键框后按下新组合即可修改。</p>
        </section>

        <!-- 窗口 -->
        <section>
          <h3><Icon name="close" :size="15" /> 关闭窗口时</h3>
          <div class="seg">
            <button :class="{ active: s.closeAction === 'exit' }" @click="setCloseAction('exit')">退出应用</button>
            <button :class="{ active: s.closeAction === 'tray' }" @click="setCloseAction('tray')">最小化到托盘</button>
          </div>
          <p class="note">选择托盘后，点击 ✕ 仅隐藏窗口，可从托盘图标恢复或退出。</p>
        </section>

        <!-- 代理 -->
        <section>
          <h3>
            <Icon name="refresh" :size="15" /> 网络代理
            <input type="checkbox" class="switch head-switch" :checked="s.proxy.enabled" @change="s.proxy.enabled = ($event.target as HTMLInputElement).checked; saveProxy()" />
          </h3>
          <div class="proxy-fields" :class="{ disabled: !s.proxy.enabled }">
            <input
              v-model="s.proxy.url"
              class="field"
              placeholder="代理地址，如 http://127.0.0.1:7890"
              :disabled="!s.proxy.enabled"
              @change="saveProxy"
            />
            <div class="proxy-cred">
              <input v-model="s.proxy.username" class="field" placeholder="账号（可选）" :disabled="!s.proxy.enabled" @change="saveProxy" />
              <input v-model="s.proxy.password" class="field" type="password" placeholder="密码（可选）" :disabled="!s.proxy.enabled" @change="saveProxy" />
            </div>
          </div>
          <p class="note">HTTP 代理，作用于平台接口与音频加载；修改后立即生效。</p>
        </section>

        <!-- 歌词 -->
        <section>
          <h3><Icon name="lyric" :size="15" /> 歌词样式</h3>
          <div class="lyric-row">
            <span class="ly-label">字号</span>
            <input
              type="range"
              min="12"
              max="30"
              step="1"
              :value="s.lyric.fontSize"
              :style="{ '--fill': sizeFill }"
              @input="setLyricSize"
              @change="commitLyric"
            />
            <span class="ly-value nums">{{ s.lyric.fontSize }}px</span>
          </div>
          <div class="lyric-row">
            <span class="ly-label">颜色</span>
            <input type="color" class="color-input" :value="s.lyric.color" @input="setLyricColor" />
            <span class="ly-value nums">{{ s.lyric.color }}</span>
          </div>
          <div class="lyric-row">
            <span class="ly-label">字体</span>
            <select class="field styled font-select" :value="s.lyric.fontFamily" @change="setLyricFont">
              <option v-for="f in FONTS" :key="f.value" :value="f.value">{{ f.label }}</option>
            </select>
          </div>
          <div class="lyric-preview" :style="{ fontSize: s.lyric.fontSize + 'px', color: s.lyric.color, fontFamily: s.lyric.fontFamily || undefined }">
            故事的小黄花，从出生那年就飘着
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.settings-modal {
  width: 560px;
  max-width: calc(100vw - 60px);
}
section {
  margin-bottom: 26px;
}
section:last-child {
  margin-bottom: 4px;
}
h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-dim);
  margin: 0 0 12px;
}
h3 svg {
  color: var(--accent);
}
.head-switch {
  margin-left: auto;
}
.note {
  font-size: 11px;
  color: var(--text-faint);
  margin: 10px 0 0;
  line-height: 1.6;
}

.hotkey-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 5px 0;
}
.hk-label {
  width: 130px;
  font-size: 13px;
  flex-shrink: 0;
}
.hk-capture {
  flex: 1;
  text-align: center;
  font-size: 12px;
  padding: 7px 10px;
  font-variant-numeric: tabular-nums;
}
.hk-capture.capturing {
  border-color: var(--accent);
  color: var(--accent-strong);
  background: var(--accent-soft);
}
.hk-double {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-dim);
  cursor: pointer;
  flex-shrink: 0;
}
.switch.mini {
  width: 30px;
  height: 18px;
  border-radius: 9px;
}
.switch.mini::after {
  width: 12px;
  height: 12px;
}
.switch.mini:checked::after {
  transform: translateX(12px);
}

.proxy-fields {
  display: flex;
  flex-direction: column;
  gap: 8px;
  transition: opacity 0.15s;
}
.proxy-fields.disabled {
  opacity: 0.5;
}
.proxy-cred {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.lyric-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 5px 0;
}
.ly-label {
  width: 40px;
  font-size: 13px;
  color: var(--text-dim);
  flex-shrink: 0;
}
.lyric-row input[type='range'] {
  flex: 1;
}
.ly-value {
  width: 64px;
  font-size: 12px;
  color: var(--text-dim);
  text-align: right;
}
.color-input {
  width: 44px;
  height: 28px;
  padding: 2px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  cursor: pointer;
}
.font-select {
  width: 200px;
}
.lyric-preview {
  margin-top: 12px;
  padding: 14px 16px;
  background: var(--bg);
  border: 1px solid var(--border-soft);
  border-radius: var(--radius-s);
  text-align: center;
  line-height: 1.6;
}
</style>
