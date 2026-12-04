import { app, BrowserWindow, shell } from 'electron'
import { join } from 'node:path'
import { registerIpc, validateAllSessions } from './ipc'
import { registerAudioScheme, registerAudioProtocol } from './core/audio-proxy'
import { settingsStore } from './core/settings-store'
import { refreshProxy } from './core/net'
import { rebindHotkeys, unbindHotkeys } from './core/hotkeys'
import { initTray, destroyTray } from './core/tray'

// 固定应用数据目录名，保证开发版与安装版共用同一份登录态
app.setName('gcmusic')
registerAudioScheme()

let mainWindow: BrowserWindow | null = null
let quitting = false

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.setAppUserModelId('com.gcmusic.app')

  function createWindow(): void {
    const win = new BrowserWindow({
      width: 1120,
      height: 740,
      minWidth: 920,
      minHeight: 600,
      show: false,
      autoHideMenuBar: true,
      backgroundColor: '#0b0d12',
      title: 'GCMusic',
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })
    mainWindow = win

    win.on('ready-to-show', () => win.show())
    win.on('close', (e) => {
      // 设置为“最小化到托盘”时，关闭按钮仅隐藏窗口
      if (!quitting && settingsStore.get().closeAction === 'tray') {
        e.preventDefault()
        win.hide()
      }
    })
    win.on('closed', () => {
      mainWindow = null
    })
    win.webContents.setWindowOpenHandler(({ url }) => {
      shell.openExternal(url)
      return { action: 'deny' }
    })

    if (process.env.ELECTRON_RENDERER_URL) {
      win.loadURL(process.env.ELECTRON_RENDERER_URL)
    } else {
      win.loadFile(join(__dirname, '../renderer/index.html'))
    }
  }

  app.whenReady().then(() => {
    registerAudioProtocol()
    createWindow()
    registerIpc(mainWindow!)
    refreshProxy()
    rebindHotkeys(mainWindow)
    initTray(mainWindow!)
    // 启动时后台校验三平台登录态，不阻塞窗口
    void validateAllSessions()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('before-quit', () => {
    quitting = true
  })

  app.on('will-quit', () => {
    unbindHotkeys()
    destroyTray()
  })

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })

  app.on('window-all-closed', () => {
    app.quit()
  })
}
