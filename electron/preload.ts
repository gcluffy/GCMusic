import { contextBridge, ipcRenderer } from 'electron'

const api = {
  listSessions: () => ipcRenderer.invoke('session:list'),
  validateAll: () => ipcRenderer.invoke('session:validateAll'),
  createQr: (platform: string, mode?: string) => ipcRenderer.invoke('login:createQr', platform, mode),
  pollQr: (platform: string, session: unknown) => ipcRenderer.invoke('login:poll', platform, session),
  logout: (platform: string) => ipcRenderer.invoke('login:logout', platform)
}

contextBridge.exposeInMainWorld('gcmusic', api)

export type GcMusicApi = typeof api
