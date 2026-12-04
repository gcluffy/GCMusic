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
}
