/**
 * 我喜欢列表持久化：保存 SongGroup（含多平台候选），播放时仍可自动换源。
 */
import { app } from 'electron'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import type { SongGroup } from '../platforms/types'

function filePath(): string {
  return join(app.getPath('userData'), 'gcmusic-favorites.json')
}

let cache: SongGroup[] | null = null

function read(): SongGroup[] {
  if (cache) return cache
  const p = filePath()
  if (existsSync(p)) {
    try {
      const list = JSON.parse(readFileSync(p, 'utf8'))
      cache = Array.isArray(list) ? list : []
      return cache
    } catch {
      // ignore
    }
  }
  cache = []
  return cache
}

function write(list: SongGroup[]): void {
  cache = list
  const p = filePath()
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, JSON.stringify(list), 'utf8')
}

export const favoritesStore = {
  list(): SongGroup[] {
    return read()
  },
  add(group: SongGroup): SongGroup[] {
    const list = read()
    if (!list.some((g) => g.key === group.key)) write([group, ...list])
    return read()
  },
  remove(key: string): SongGroup[] {
    write(read().filter((g) => g.key !== key))
    return read()
  }
}
