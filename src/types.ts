export type Platform = 'netease' | 'qq' | 'kugou'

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

export interface GcMusicApi {
  listSessions(): Promise<SessionMap>
  validateAll(): Promise<SessionMap>
  createQr(platform: Platform, mode?: string): Promise<QrSession>
  pollQr(platform: Platform, session: QrSession): Promise<QrPollResult>
  logout(platform: Platform): Promise<SessionMap>
}

declare global {
  interface Window {
    gcmusic: GcMusicApi
  }
}
