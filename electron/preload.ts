import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'

const api = {
  listSessions: () => ipcRenderer.invoke('session:list'),
  validateAll: () => ipcRenderer.invoke('session:validateAll'),
  createQr: (platform: string, mode?: string) => ipcRenderer.invoke('login:createQr', platform, mode),
  pollQr: (platform: string, session: unknown) => ipcRenderer.invoke('login:poll', platform, session),
  logout: (platform: string) => ipcRenderer.invoke('login:logout', platform),
  searchAggregate: (keyword: string, page?: number) => ipcRenderer.invoke('search:aggregate', keyword, page),
  resolvePlay: (track: unknown, quality: string) => ipcRenderer.invoke('play:resolve', track, quality),
  freeResolve: (track: unknown) => ipcRenderer.invoke('play:freeResolve', track),
  settingsGet: () => ipcRenderer.invoke('settings:get'),
  settingsSet: (settings: unknown) => ipcRenderer.invoke('settings:set', settings),
  favoritesList: () => ipcRenderer.invoke('favorites:list'),
  favoritesAdd: (group: unknown) => ipcRenderer.invoke('favorites:add', group),
  favoritesRemove: (key: string) => ipcRenderer.invoke('favorites:remove', key),
  chartsList: (platform: string) => ipcRenderer.invoke('charts:list', platform),
  chartsSongs: (platform: string, chartId: string) => ipcRenderer.invoke('charts:songs', platform, chartId),
  lyricGet: (track: unknown) => ipcRenderer.invoke('lyric:get', track),
  onHotkey: (cb: (action: string) => void) => {
    const listener = (_e: IpcRendererEvent, action: string) => cb(action)
    ipcRenderer.on('hotkey:action', listener)
    return () => ipcRenderer.removeListener('hotkey:action', listener)
  }
}

contextBridge.exposeInMainWorld('gcmusic', api)

export type GcMusicApi = typeof api
