/**
 * 统一出口网络层：undici fetch + 可选 HTTP 代理（支持账号密码）。
 * 平台 API 与音频代理都走这里，设置里开关代理即时生效。
 */
import { fetch as uFetch, ProxyAgent, type RequestInit } from 'undici'
import { settingsStore } from './settings-store'

let dispatcher: ProxyAgent | null = null
let dispatcherKey = ''

function proxyUri(): string | null {
  const p = settingsStore.get().proxy
  if (!p.enabled || !p.url.trim()) return null
  let raw = p.url.trim()
  if (!/^[a-z]+:\/\//i.test(raw)) raw = `http://${raw}`
  try {
    const u = new URL(raw)
    if (p.username) u.username = encodeURIComponent(p.username)
    if (p.password) u.password = encodeURIComponent(p.password)
    return u.toString()
  } catch {
    return null
  }
}

/** 设置变更后调用，重建代理 dispatcher */
export function refreshProxy(): void {
  const uri = proxyUri()
  const key = uri ?? ''
  if (key === dispatcherKey) return
  dispatcherKey = key
  if (dispatcher) {
    void dispatcher.close().catch(() => undefined)
    dispatcher = null
  }
  if (uri) dispatcher = new ProxyAgent({ uri, connectTimeout: 15_000 })
}

export interface PFetchOptions extends RequestInit {
  timeoutMs?: number
}

export async function pfetch(url: string, opts: PFetchOptions = {}): Promise<Response> {
  refreshProxy()
  const { timeoutMs, ...init } = opts
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs ?? 15000)
  try {
    return (await uFetch(url, {
      ...init,
      signal: controller.signal,
      dispatcher: dispatcher ?? undefined
    })) as unknown as Response
  } finally {
    clearTimeout(timer)
  }
}
