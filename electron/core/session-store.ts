import { app, safeStorage } from 'electron'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import type { Platform } from '../platforms/types'

export interface SavedSession {
  cookies: Record<string, string>
  savedAt: number
}

export type SessionMap = Partial<Record<Platform, SavedSession>>

function filePath(): string {
  return join(app.getPath('userData'), 'gcmusic-sessions.dat')
}

function readAll(): SessionMap {
  const p = filePath()
  if (!existsSync(p)) return {}
  try {
    const raw = readFileSync(p, 'utf8')
    if (!raw) return {}
    if (safeStorage.isEncryptionAvailable()) {
      const decrypted = safeStorage.decryptString(Buffer.from(raw, 'base64'))
      return JSON.parse(decrypted) as SessionMap
    }
    return JSON.parse(raw) as SessionMap
  } catch {
    return {}
  }
}

function writeAll(map: SessionMap): void {
  const p = filePath()
  mkdirSync(dirname(p), { recursive: true })
  const json = JSON.stringify(map)
  if (safeStorage.isEncryptionAvailable()) {
    writeFileSync(p, safeStorage.encryptString(json).toString('base64'), 'utf8')
  } else {
    // Windows DPAPI 不可用时的兜底（正常 Windows 环境不会走到这里）
    writeFileSync(p, json, 'utf8')
  }
}

export const sessionStore = {
  get(platform: Platform): SavedSession | null {
    return readAll()[platform] ?? null
  },
  getAll(): SessionMap {
    return readAll()
  },
  save(platform: Platform, cookies: Record<string, string>): void {
    const map = readAll()
    map[platform] = { cookies, savedAt: Date.now() }
    writeAll(map)
  },
  clear(platform: Platform): void {
    const map = readAll()
    delete map[platform]
    writeAll(map)
  }
}
