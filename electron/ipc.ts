import { ipcMain } from 'electron'
import { PLATFORMS, type Platform, type PlatformAdapter, type QrSession, type UserInfo } from './platforms/types'
import { NeteaseAdapter } from './platforms/netease'
import { QQAdapter } from './platforms/qq'
import { KugouAdapter } from './platforms/kugou'
import { sessionStore } from './core/session-store'

const adapters: Record<Platform, PlatformAdapter> = {
  netease: new NeteaseAdapter(),
  qq: new QQAdapter(),
  kugou: new KugouAdapter()
}

const userCache: Partial<Record<Platform, UserInfo | null>> = {}

export interface SessionSnapshot {
  hasSession: boolean
  valid: boolean
  user: UserInfo | null
}

function snapshot(): Record<Platform, SessionSnapshot> {
  const out = {} as Record<Platform, SessionSnapshot>
  for (const p of PLATFORMS) {
    const saved = sessionStore.get(p)
    const user = userCache[p] ?? null
    out[p] = { hasSession: !!saved, valid: !!user, user }
  }
  return out
}

export async function validateAllSessions(): Promise<void> {
  await Promise.all(
    PLATFORMS.map(async (p) => {
      const saved = sessionStore.get(p)
      if (!saved) {
        userCache[p] = null
        return
      }
      try {
        userCache[p] = await adapters[p].validateSession(saved.cookies)
      } catch {
        userCache[p] = null
      }
    })
  )
}

export function registerIpc(): void {
  ipcMain.handle('session:list', () => snapshot())

  ipcMain.handle('session:validateAll', async () => {
    await validateAllSessions()
    return snapshot()
  })

  ipcMain.handle('login:createQr', (_e, platform: Platform, mode?: string) => {
    return adapters[platform].createQrLogin(mode)
  })

  ipcMain.handle('login:poll', async (_e, platform: Platform, session: QrSession) => {
    const result = await adapters[platform].pollQrLogin(session)
    if (result.status === 'success' && result.cookies) {
      sessionStore.save(platform, result.cookies)
      try {
        result.user = await adapters[platform].validateSession(result.cookies)
      } catch {
        result.user = null
      }
      userCache[platform] = result.user ?? null
    }
    return result
  })

  ipcMain.handle('login:logout', (_e, platform: Platform) => {
    sessionStore.clear(platform)
    userCache[platform] = null
    return snapshot()
  })
}
