/**
 * 设备标识持久化（酷狗 dfid 等）。
 * dfid 不是敏感凭证，明文 JSON 存储即可；避免每次运行重复注册设备触发风控。
 */
import { app } from 'electron'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'

export interface DeviceInfo {
  dfid?: string
  mid?: string
}

function filePath(): string {
  return join(app.getPath('userData'), 'gcmusic-device.json')
}

export const deviceStore = {
  get(): DeviceInfo {
    const p = filePath()
    if (!existsSync(p)) return {}
    try {
      return JSON.parse(readFileSync(p, 'utf8')) as DeviceInfo
    } catch {
      return {}
    }
  },
  save(patch: DeviceInfo): void {
    const p = filePath()
    mkdirSync(dirname(p), { recursive: true })
    writeFileSync(p, JSON.stringify({ ...this.get(), ...patch }), 'utf8')
  },
  clearDfid(): void {
    const info = this.get()
    delete info.dfid
    const p = filePath()
    mkdirSync(dirname(p), { recursive: true })
    writeFileSync(p, JSON.stringify(info), 'utf8')
  }
}
