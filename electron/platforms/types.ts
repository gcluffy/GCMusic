export type Platform = 'netease' | 'qq' | 'kugou'

export const PLATFORMS: Platform[] = ['netease', 'qq', 'kugou']

export const PLATFORM_NAMES: Record<Platform, string> = {
  netease: '网易云音乐',
  qq: 'QQ音乐',
  kugou: '酷狗音乐'
}

export type QrStatus = 'waiting' | 'scanned' | 'success' | 'expired' | 'refused'

export interface QrSession {
  key: string
  qrDataUrl: string
  /** QQ 平台: 'wx' | 'qq' */
  mode?: string
  /** 跨请求需要携带的上下文（qrsig / mid 等） */
  extra?: Record<string, string>
}

export interface QrPollResult {
  status: QrStatus
  cookies?: Record<string, string>
  user?: UserInfo | null
  message?: string
}

export interface UserInfo {
  userId?: string
  nickname?: string
  avatarUrl?: string
  vip?: boolean
  vipLabel?: string
}

export interface PlatformAdapter {
  readonly platform: Platform
  createQrLogin(mode?: string): Promise<QrSession>
  pollQrLogin(session: QrSession): Promise<QrPollResult>
  /** 校验持久化登录态；失效返回 null */
  validateSession(cookies: Record<string, string>): Promise<UserInfo | null>
  /** 可选：登录态过期时尝试刷新，返回新 cookies；无法刷新返回 null */
  refreshSession?(cookies: Record<string, string>): Promise<Record<string, string> | null>
  search(keyword: string, page: number, cookies: Record<string, string>): Promise<Track[]>
  getPlayUrl(track: Track, quality: Quality, cookies: Record<string, string>): Promise<PlayUrl | null>
  /** 可选：排行榜列表 */
  charts?(cookies: Record<string, string>): Promise<ChartInfo[]>
  /** 可选：榜单歌曲（Top50） */
  chartSongs?(chartId: string, cookies: Record<string, string>): Promise<Track[]>
  /** 可选：LRC 歌词文本 */
  lyric?(track: Track, cookies: Record<string, string>): Promise<string | null>
}

export interface ChartInfo {
  id: string
  name: string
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
  /** 平台特有字段（酷狗 albumAudioId/albumId、QQ mediaMid 等） */
  extra?: Record<string, string>
}

export interface PlayUrl {
  url: string
  headers: Record<string, string>
  quality: Quality
  bitrate?: number
  isTrial: boolean
  /** epoch ms，过期后代理层自动重取 */
  expiresAt: number
}

export interface SongGroup {
  key: string
  candidates: Track[]
}
