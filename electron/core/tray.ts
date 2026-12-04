/**
 * 系统托盘：关闭行为为“最小化到托盘”时隐藏窗口而非退出。
 */
import { Tray, Menu, nativeImage, app, type BrowserWindow } from 'electron'
import { join } from 'node:path'

let tray: Tray | null = null

export function initTray(win: BrowserWindow): void {
  if (tray) return
  const iconPath = join(__dirname, '../assets/tray.png')
  const icon = nativeImage.createFromPath(iconPath)
  tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon)
  tray.setToolTip('GCMusic')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: '显示窗口',
        click: () => {
          win.show()
          win.focus()
        }
      },
      { type: 'separator' },
      { label: '退出', click: () => app.quit() }
    ])
  )
  tray.on('click', () => {
    if (win.isVisible() && !win.isMinimized()) win.focus()
    else {
      win.show()
      win.focus()
    }
  })
}

export function destroyTray(): void {
  tray?.destroy()
  tray = null
}
