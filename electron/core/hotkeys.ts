/**
 * 全局快捷键：按设置注册 globalShortcut。
 * double=true 的绑定需 450ms 内按两次才触发（如双击 F1 最小化/恢复）。
 * 播放类动作通过 IPC 发给渲染层；窗口类动作在主进程处理。
 */
import { globalShortcut, type BrowserWindow } from 'electron'
import { settingsStore, type HotkeyAction } from './settings-store'

const DOUBLE_WINDOW_MS = 450
const lastPress = new Map<string, number>()

export type HotkeyHandler = (action: HotkeyAction) => void

let onAction: HotkeyHandler | null = null

export function setHotkeyHandler(fn: HotkeyHandler): void {
  onAction = fn
}

export function rebindHotkeys(win: BrowserWindow | null): void {
  globalShortcut.unregisterAll()
  lastPress.clear()
  for (const binding of settingsStore.get().hotkeys) {
    if (!binding.accelerator) continue
    let ok = false
    try {
      ok = globalShortcut.register(binding.accelerator, () => {
      if (binding.double) {
        const now = Date.now()
        const prev = lastPress.get(binding.action) ?? 0
        if (now - prev > DOUBLE_WINDOW_MS) {
          lastPress.set(binding.action, now)
          return
        }
        lastPress.delete(binding.action)
      }
      if (binding.action === 'minimize-toggle') {
        if (!win || win.isDestroyed()) return
        if (win.isVisible() && !win.isMinimized()) win.minimize()
        else {
          win.show()
          win.focus()
        }
        return
      }
      onAction?.(binding.action)
      })
    } catch {
      // 非法 accelerator（旧设置或手改文件）直接跳过，避免崩溃
    }
    if (!ok) console.warn(`[hotkeys] 注册失败（可能被占用）: ${binding.accelerator}`)
  }
}

export function unbindHotkeys(): void {
  globalShortcut.unregisterAll()
}
