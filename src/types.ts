export type Platform = 'netease' | 'qq' | 'kugou'

export const PLATFORM_NAMES: Record<Platform, string> = {
  netease: '网易云',
  qq: 'QQ音乐',
  kugou: '酷狗'
}

export const PLATFORM_COLORS: Record<Platform, string> = {
  netease: '#e60026',
  qq: '#31c27c',
  kugou: '#2ba0e8'
}

export type Quality = 'standard' | 'exhigh' | 'lossless'

export const QUALITY_LABELS: Record<Quality, string> = {
  standard: '标准 128k',
  exhigh: '高品 320k',
  lossless: '无损 FLAC'
}

export interface Track {
  uid: string
  platform: Platform
  platformSongId: string
  name: string
  artists: string[]
  album: string
  durationMs: number
  cover?: string
  vipOnly: boolean
  extra?: Record<string, string>
}

export interface SongGroup {
  key: string
  candidates: Track[]
}

export interface ResolveResult {
  src: string
  quality: Quality
  bitrate?: number
  isTrial: boolean
  /** 备选音源来源标签（平台源为空） */
  source?: string
}

export interface SearchResult {
  groups: SongGroup[]
  errors: Partial<Record<Platform, string>>
}

export interface QrSession {
  key: string
  qrDataUrl: string
  mode?: string
  extra?: Record<string, string>
}

export interface UserInfo {
  userId?: string
  nickname?: string
  avatarUrl?: string
  vip?: boolean
  vipLabel?: string
}

export interface QrPollResult {
  status: 'waiting' | 'scanned' | 'success' | 'expired' | 'refused'
  cookies?: Record<string, string>
  user?: UserInfo | null
  message?: string
}

export interface SessionSnapshot {
  hasSession: boolean
  valid: boolean
  user: UserInfo | null
}

export type SessionMap = Record<Platform, SessionSnapshot>

export type HotkeyAction = 'play-pause' | 'prev' | 'next' | 'minimize-toggle'

export const HOTKEY_LABELS: Record<HotkeyAction, string> = {
  'play-pause': '播放 / 暂停',
  prev: '上一首',
  next: '下一首',
  'minimize-toggle': '最小化 / 恢复窗口'
}

export interface HotkeyBinding {
  action: HotkeyAction
  accelerator: string
  double: boolean
}

export interface Settings {
  hotkeys: HotkeyBinding[]
  closeAction: 'exit' | 'tray'
  proxy: { enabled: boolean; url: string; username: string; password: string }
  lyric: { fontSize: number; color: string; fontFamily: string }
}

export interface ChartInfo {
  id: string
  name: string
}

export interface LyricLine {
  time: number
  text: string
}

export interface GcMusicApi {
  listSessions(): Promise<SessionMap>
  validateAll(): Promise<SessionMap>
  createQr(platform: Platform, mode?: string): Promise<QrSession>
  pollQr(platform: Platform, session: QrSession): Promise<QrPollResult>
  logout(platform: Platform): Promise<SessionMap>
  searchAggregate(keyword: string, page?: number): Promise<SearchResult>
  resolvePlay(track: Track, quality: Quality): Promise<ResolveResult | null>
  freeResolve(track: Track): Promise<ResolveResult | null>
  settingsGet(): Promise<Settings>
  settingsSet(settings: Settings): Promise<Settings>
  favoritesList(): Promise<SongGroup[]>
  favoritesAdd(group: SongGroup): Promise<SongGroup[]>
  favoritesRemove(key: string): Promise<SongGroup[]>
  chartsList(platform: Platform): Promise<ChartInfo[]>
  chartsSongs(platform: Platform, chartId: string): Promise<SongGroup[]>
  lyricGet(track: Track): Promise<string | null>
  onHotkey(cb: (action: string) => void): () => void
}

declare global {
  interface Window {
    gcmusic: GcMusicApi
  }
}
