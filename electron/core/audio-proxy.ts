/**
 * gcmedia:// 音频代理：
 * - 主进程注入各平台防盗链请求头，流式转发，支持 Range 拖动
 * - URL 过期/403 时自动重新取址并续播
 */
import { protocol } from 'electron'
import { randomUUID } from 'node:crypto'
import { pfetch } from './net'
import type { Platform, PlayUrl, Quality, Track } from '../platforms/types'

interface CacheEntry {
  playUrl: PlayUrl
  /** 过期/403 时重新取址；平台源走 resolver，免费源走解析闭包 */
  refresh: (() => Promise<PlayUrl | null>) | null
}

export interface ResolveResult {
  src: string
  quality: Quality
  bitrate?: number
  isTrial: boolean
  /** 备选音源来源标签（平台源为空） */
  source?: string
}

type UrlResolver = (track: Track, quality: Quality, cookies: Record<string, string>) => Promise<PlayUrl | null>

const cache = new Map<string, CacheEntry>()
let resolver: UrlResolver | null = null

export function setUrlResolver(fn: UrlResolver): void {
  resolver = fn
}

export function registerAudioScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: 'gcmedia', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
  ])
}

export async function resolveAndCache(
  track: Track,
  quality: Quality,
  cookies: Record<string, string>
): Promise<ResolveResult | null> {
  if (!resolver) return null
  const playUrl = await resolver(track, quality, cookies)
  if (!playUrl) return null
  const r = resolver
  return storeEntry(playUrl, () => (r ? r(track, quality, cookies) : Promise.resolve(null)))
}

/** 缓存免费解析得到的任意上游地址（透传模式），refresh 用于过期重取 */
export function cacheFreeUrl(
  playUrl: PlayUrl,
  refresh: (() => Promise<PlayUrl | null>) | null,
  source: string
): ResolveResult {
  const result = storeEntry(playUrl, refresh)
  result.source = source
  return result
}

function storeEntry(playUrl: PlayUrl, refresh: (() => Promise<PlayUrl | null>) | null): ResolveResult {
  const id = randomUUID()
  cache.set(id, { playUrl, refresh })
  // 控制缓存规模
  if (cache.size > 60) {
    const oldest = cache.keys().next().value
    if (oldest) cache.delete(oldest)
  }
  return { src: `gcmedia://audio/${id}`, quality: playUrl.quality, bitrate: playUrl.bitrate, isTrial: playUrl.isTrial }
}

async function fetchUpstream(entry: CacheEntry, range: string | null): Promise<Response> {
  const headers: Record<string, string> = { ...entry.playUrl.headers }
  if (range) headers['Range'] = range
  return pfetch(entry.playUrl.url, { headers, redirect: 'follow', timeoutMs: 30000 })
}

export function registerAudioProtocol(): void {
  protocol.handle('gcmedia', async (request) => {
    const url = new URL(request.url)
    const id = url.pathname.replace(/^\//, '')
    const entry = cache.get(id)
    if (!entry) return new Response('not found', { status: 404 })

    const range = request.headers.get('range')
    try {
      let upstream = await fetchUpstream(entry, range)
      const expired = Date.now() > entry.playUrl.expiresAt
      if (upstream.status === 403 || upstream.status === 404 || upstream.status === 410 || expired) {
        if (entry.refresh) {
          const fresh = await entry.refresh()
          if (fresh) {
            entry.playUrl = fresh
            upstream = await fetchUpstream(entry, range)
          }
        }
      }
      if (!upstream.ok && upstream.status !== 206) {
        return new Response('upstream error', { status: 502 })
      }
      const headers = new Headers()
      for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        const v = upstream.headers.get(h)
        if (v) headers.set(h, v)
      }
      if (!headers.has('accept-ranges')) headers.set('accept-ranges', 'bytes')
      return new Response(upstream.body, { status: upstream.status, headers })
    } catch {
      return new Response('proxy error', { status: 502 })
    }
  })
}
