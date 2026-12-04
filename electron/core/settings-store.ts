/**
 * 用户设置持久化（明文 JSON，非敏感；代理密码仅本机存储）。
 */
import { app } from 'electron'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'

export type HotkeyAction = 'play-pause' | 'prev' | 'next' | 'minimize-toggle'

export interface HotkeyBinding {
  action: HotkeyAction
  /** Electron accelerator，空串表示禁用 */
  accelerator: string
  /** 双击触发（如双击 F1 最小化/恢复） */
  double: boolean
}

export interface Settings {
  hotkeys: HotkeyBinding[]
  closeAction: 'exit' | 'tray'
  proxy: { enabled: boolean; url: string; username: string; password: string }
  lyric: { fontSize: number; color: string; fontFamily: string }
}

export const HOTKEY_LABELS: Record<HotkeyAction, string> = {
  'play-pause': '播放 / 暂停',
  prev: '上一首',
  next: '下一首',
  'minimize-toggle': '最小化 / 恢复窗口'
}

export function defaultSettings(): Settings {
  return {
    hotkeys: [
      { action: 'play-pause', accelerator: 'MediaPlayPause', double: false },
      { action: 'prev', accelerator: 'MediaPreviousTrack', double: false },
      { action: 'next', accelerator: 'MediaNextTrack', double: false },
      { action: 'minimize-toggle', accelerator: 'F1', double: true }
    ],
    closeAction: 'exit',
    proxy: { enabled: false, url: '', username: '', password: '' },
    lyric: { fontSize: 16, color: '#232833', fontFamily: '' }
  }
}

function filePath(): string {
  return join(app.getPath('userData'), 'gcmusic-settings.json')
}

let cache: Settings | null = null

export const settingsStore = {
  get(): Settings {
    if (cache) return cache
    const base = defaultSettings()
    const p = filePath()
    if (existsSync(p)) {
      try {
        const saved = JSON.parse(readFileSync(p, 'utf8')) as Partial<Settings>
        cache = {
          hotkeys:
            Array.isArray(saved.hotkeys) && saved.hotkeys.length
              ? saved.hotkeys.map((h) => ({
                  ...h,
                  // 历史版本写入了非法 accelerator，迁移为 Electron 合法名
                  accelerator: h.accelerator === 'MediaPrevTrack' ? 'MediaPreviousTrack' : h.accelerator
                }))
              : base.hotkeys,
          closeAction: saved.closeAction === 'tray' ? 'tray' : 'exit',
          proxy: { ...base.proxy, ...(saved.proxy ?? {}) },
          lyric: {
            ...base.lyric,
            ...(saved.lyric ?? {}),
            // 深色主题遗留的浅色歌词默认值，迁移为浅色主题下的深色
            color:
              saved.lyric?.color === '#e6e8ee' || saved.lyric?.color === '#e8ebf4'
                ? '#232833'
                : (saved.lyric?.color ?? base.lyric.color)
          }
        }
        return cache
      } catch {
        // 损坏时回落默认
      }
    }
    cache = base
    return cache
  },
  save(next: Settings): void {
    cache = next
    const p = filePath()
    mkdirSync(dirname(p), { recursive: true })
    writeFileSync(p, JSON.stringify(next, null, 2), 'utf8')
  }
}
