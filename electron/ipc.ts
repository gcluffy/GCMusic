import { ipcMain, type BrowserWindow } from 'electron'
import { PLATFORMS, type Platform, type PlatformAdapter, type QrSession, type UserInfo } from './platforms/types'
import { NeteaseAdapter } from './platforms/netease'
import { QQAdapter } from './platforms/qq'
import { KugouAdapter } from './platforms/kugou'
import { sessionStore } from './core/session-store'
import { settingsStore, type Settings } from './core/settings-store'
import { favoritesStore } from './core/favorites-store'
import { refreshProxy } from './core/net'
import { rebindHotkeys, setHotkeyHandler } from './core/hotkeys'
import { mergeTracks } from './core/source-resolver'
import { resolveAndCache, cacheFreeUrl, setUrlResolver } from './core/audio-proxy'
import { resolveFree, type FreeResult } from './core/free-source'
import { rateLimited } from './core/rate-limiter'
import type { PlayUrl, Quality, SongGroup, Track } from './platforms/types'

const adapters: Record<Platform, PlatformAdapter> = {
  netease: new NeteaseAdapter(),
  qq: new QQAdapter(),
  kugou: new KugouAdapter()
}

const userCache: Partial<Record<Platform, UserInfo | null>> = {}

function freeToPlayUrl(f: FreeResult): PlayUrl {
  return {
    url: f.url,
    headers: f.headers,
    quality: f.quality,
    bitrate: f.bitrate,
    isTrial: f.isTrial,
    expiresAt: Date.now() + f.ttlMs
  }
}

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
      userCache[p] = await validateWithRefresh(p, saved.cookies)
    })
  )
}

/** 校验登录态；失效时尝试刷新凭证并持久化，再校验一次 */
async function validateWithRefresh(p: Platform, cookies: Record<string, string>): Promise<UserInfo | null> {
  let user: UserInfo | null = null
  try {
    user = await adapters[p].validateSession(cookies)
  } catch {
    user = null
  }
  if (!user && adapters[p].refreshSession) {
    try {
      const fresh = await adapters[p].refreshSession!(cookies)
      if (fresh) {
        sessionStore.save(p, fresh)
        user = await adapters[p].validateSession(fresh)
      }
    } catch {
      // 刷新失败保持未登录态，UI 引导重新扫码
    }
  }
  return user
}

/** 取播放地址；失败且平台支持刷新时，刷新凭证后重试一次（应对运行中 musickey 过期） */
async function resolvePlayUrl(
  track: Track,
  quality: Quality,
  fallbackCookies: Record<string, string>
): Promise<PlayUrl | null> {
  const adapter = adapters[track.platform]
  const cookies = sessionStore.get(track.platform)?.cookies ?? fallbackCookies
  let url = await rateLimited(track.platform, () => adapter.getPlayUrl(track, quality, cookies))
  if (!url && adapter.refreshSession && sessionStore.get(track.platform)) {
    try {
      const fresh = await adapter.refreshSession(cookies)
      if (fresh) {
        sessionStore.save(track.platform, fresh)
        url = await rateLimited(track.platform, () => adapter.getPlayUrl(track, quality, fresh))
      }
    } catch {
      // 忽略刷新异常，按取址失败处理
    }
  }
  return url
}

export function registerIpc(win: BrowserWindow): void {
  setUrlResolver((track, quality, cookies) => resolvePlayUrl(track, quality, cookies))
  setHotkeyHandler((action) => {
    if (!win.isDestroyed()) win.webContents.send('hotkey:action', action)
  })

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

  ipcMain.handle('search:aggregate', async (_e, keyword: string, page: number = 1) => {
    const loggedIn = new Set<Platform>(PLATFORMS.filter((p) => !!userCache[p]))
    const errors: Partial<Record<Platform, string>> = {}
    const results = await Promise.all(
      PLATFORMS.map(async (p) => {
        const cookies = sessionStore.get(p)?.cookies ?? {}
        try {
          return await rateLimited(p, () => adapters[p].search(keyword, page, cookies))
        } catch (err: any) {
          errors[p] = err?.message ?? '搜索失败'
          return [] as Track[]
        }
      })
    )
    const groups = mergeTracks(results.flat(), loggedIn)
    return { groups, errors }
  })

  ipcMain.handle('play:resolve', async (_e, track: Track, quality: Quality) => {
    const cookies = sessionStore.get(track.platform)?.cookies ?? {}
    try {
      return await resolveAndCache(track, quality, cookies)
    } catch {
      return null
    }
  })

  /** 免费解析备选音源：平台候选失败/仅试听时兜底，返回 gcmedia 透传地址 */
  ipcMain.handle('play:freeResolve', async (_e, track: Track) => {
    try {
      const free = await resolveFree(track)
      if (!free) return null
      const refresh = async () => {
        const again = await resolveFree(track)
        return again ? freeToPlayUrl(again) : null
      }
      return cacheFreeUrl(freeToPlayUrl(free), refresh, free.source)
    } catch {
      return null
    }
  })

  ipcMain.handle('settings:get', () => settingsStore.get())

  ipcMain.handle('settings:set', (_e, next: Settings) => {
    settingsStore.save(next)
    refreshProxy()
    rebindHotkeys(win)
    return settingsStore.get()
  })

  ipcMain.handle('favorites:list', () => favoritesStore.list())
  ipcMain.handle('favorites:add', (_e, group: SongGroup) => favoritesStore.add(group))
  ipcMain.handle('favorites:remove', (_e, key: string) => favoritesStore.remove(key))

  ipcMain.handle('charts:list', async (_e, platform: Platform) => {
    const cookies = sessionStore.get(platform)?.cookies ?? {}
    try {
      return (await adapters[platform].charts?.(cookies)) ?? []
    } catch {
      return []
    }
  })

  ipcMain.handle('charts:songs', async (_e, platform: Platform, chartId: string) => {
    const cookies = sessionStore.get(platform)?.cookies ?? {}
    const tracks = await rateLimited(
      platform,
      async () => (await adapters[platform].chartSongs?.(chartId, cookies)) ?? []
    )
    // 与搜索一致的分组 key，收藏可与搜索结果互通；单平台内保持榜单顺序
    const loggedIn = new Set<Platform>(PLATFORMS.filter((p) => !!userCache[p]))
    return mergeTracks(tracks, loggedIn)
  })

  ipcMain.handle('lyric:get', async (_e, track: Track) => {
    const cookies = sessionStore.get(track.platform)?.cookies ?? {}
    try {
      return (await adapters[track.platform].lyric?.(track, cookies)) ?? null
    } catch {
      return null
    }
  })
}
