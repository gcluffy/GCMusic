import { app, BrowserWindow, shell } from 'electron'
import { join } from 'node:path'
import { registerIpc, validateAllSessions } from './ipc'
import { registerAudioScheme, registerAudioProtocol } from './core/audio-proxy'

// 固定应用数据目录名，保证开发版与安装版共用同一份登录态
app.setName('gcmusic')
registerAudioScheme()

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
      backgroundColor: '#0f1115',
      title: 'GCMusic',
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })

    win.on('ready-to-show', () => win.show())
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
    registerIpc()
    registerAudioProtocol()
    createWindow()
    // 启动时后台校验三平台登录态，不阻塞窗口
    void validateAllSessions()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('second-instance', () => {
    const wins = BrowserWindow.getAllWindows()
    if (wins.length > 0) {
      if (wins[0].isMinimized()) wins[0].restore()
      wins[0].focus()
    }
  })

  app.on('window-all-closed', () => {
    app.quit()
  })
}
