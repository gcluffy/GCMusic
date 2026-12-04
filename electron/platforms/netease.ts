/**
 * 网易云音乐适配器
 * 协议参考: NeteaseCloudMusicApiEnhanced/api-enhanced (weapi)
 * 登录: /weapi/login/qrcode/unikey -> 扫码轮询 /weapi/login/qrcode/client/login
 */
import { createCipheriv, createPublicKey, randomBytes } from 'node:crypto'
import QRCode from 'qrcode'
import { http, cookieHeader } from './http'
import type { PlatformAdapter, QrSession, QrPollResult, UserInfo, Track, PlayUrl, Quality, ChartInfo } from './types'

const IV = '0102030405060708'
const PRESET_KEY = '0CoJUm6Qyw8W8jud'
const BASE62 = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDgtQn2JZ34ZC28NWYpAUd98iZ37BUrX/aKzmFbt7clFSs6sXqHauqKWqdtLkF2KexO40H1YTX8z2lSgBBOAxLsvaklV8k4cBFK9snQXE9/DDaFt6Rr7iVZMldczhC0JNgTz+SHXT6CBHuX3e9SdB1Ua44oncaTWz7OBGLbCiK45wIDAQAB
-----END PUBLIC KEY-----`
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0'
const DOMAIN = 'https://music.163.com'

const jwk = createPublicKey(PUBLIC_KEY_PEM).export({ format: 'jwk' }) as { n: string; e: string }
const RSA_N = BigInt('0x' + Buffer.from(jwk.n, 'base64url').toString('hex'))
const RSA_E = BigInt('0x' + Buffer.from(jwk.e, 'base64url').toString('hex'))

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n
  let b = base % mod
  let e = exp
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod
    b = (b * b) % mod
    e >>= 1n
  }
  return result
}

function aesCbc(text: string, key: string): string {
  const cipher = createCipheriv('aes-128-cbc', Buffer.from(key, 'utf8'), Buffer.from(IV, 'utf8'))
  return Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]).toString('base64')
}

function rsaNoPad(text: string): string {
  const m = BigInt('0x' + Buffer.from(text, 'utf8').toString('hex'))
  return modPow(m, RSA_E, RSA_N).toString(16).padStart(256, '0')
}

function weapi(object: unknown): { params: string; encSecKey: string } {
  const text = JSON.stringify(object)
  let secretKey = ''
  const rnd = randomBytes(16)
  for (let i = 0; i < 16; i++) secretKey += BASE62.charAt(rnd[i] % 62)
  return {
    params: aesCbc(aesCbc(text, PRESET_KEY), secretKey),
    encSecKey: rsaNoPad(secretKey.split('').reverse().join(''))
  }
}

export class NeteaseAdapter implements PlatformAdapter {
  readonly platform = 'netease' as const

  private baseCookies: Record<string, string> = {
    os: 'pc',
    appver: '3.1.17.204416',
    channel: 'netease',
    osver: 'Microsoft-Windows-10-Professional-build-19045-64bit',
    __remember_me: 'true',
    _ntes_nuid: randomBytes(16).toString('hex')
  }

  private async request(path: string, data: unknown, cookies: Record<string, string> = {}) {
    const enc = weapi(data)
    // weapi 统一走 /weapi/ 前缀；参考实现会把 '/api/xxx' 改写为 '/weapi/xxx'
    const url = `${DOMAIN}/weapi/${path.replace(/^\/api\//, '')}`
    const res = await http(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Referer: `${DOMAIN}/`,
        'User-Agent': UA
      },
      cookies: { ...this.baseCookies, ...cookies },
      body: new URLSearchParams(enc).toString(),
      timeoutMs: 15000
    })
    return res
  }

  async createQrLogin(): Promise<QrSession> {
    const res = await this.request('login/qrcode/unikey', { type: 3 })
    const body = res.json<{ code: number; unikey?: string }>()
    if (body.code !== 200 || !body.unikey) {
      throw new Error(`网易云二维码获取失败: ${JSON.stringify(body).slice(0, 200)}`)
    }
    const url = `${DOMAIN}/login?codekey=${body.unikey}`
    return { key: body.unikey, qrDataUrl: await QRCode.toDataURL(url, { width: 220, margin: 1 }) }
  }

  async pollQrLogin(session: QrSession): Promise<QrPollResult> {
    const res = await this.request('login/qrcode/client/login', { key: session.key, type: 3 })
    const body = res.json<{ code: number; message?: string; nickname?: string }>()
    switch (body.code) {
      case 800:
        return { status: 'expired', message: '二维码已过期' }
      case 801:
        return { status: 'waiting' }
      case 802:
        return { status: 'scanned', message: body.nickname ? `${body.nickname} 已扫码` : '已扫码，请在手机确认' }
      case 803: {
        const cookies = { ...this.baseCookies, ...res.setCookies }
        if (!cookies.MUSIC_U) return { status: 'expired', message: '登录成功但未返回凭证，请重试' }
        return { status: 'success', cookies }
      }
      default:
        return { status: 'waiting', message: body.message }
    }
  }

  async validateSession(cookies: Record<string, string>): Promise<UserInfo | null> {
    if (!cookies.MUSIC_U) return null
    const res = await this.request('nuser/account/get', {}, cookies)
    const body = res.json<{ code: number; account?: any; profile?: any }>()
    if (body.code !== 200 || !body.profile) return null
    return {
      userId: String(body.account?.id ?? ''),
      nickname: body.profile.nickname,
      avatarUrl: body.profile.avatarUrl,
      vip: (body.account?.vipType ?? 0) > 0,
      vipLabel: (body.account?.vipType ?? 0) > 0 ? '黑胶VIP' : undefined
    }
  }

  async search(keyword: string, page: number, cookies: Record<string, string>): Promise<Track[]> {
    const res = await this.request(
      'cloudsearch/pc',
      { s: keyword, type: 1, limit: 30, offset: (page - 1) * 30, total: true },
      cookies
    )
    const body = res.json<any>()
    const songs = body?.result?.songs ?? []
    return songs.map((s: any) => this.mapSong(s))
  }

  private mapSong(s: any): Track {
    return {
      uid: `netease:${s.id}`,
      platform: 'netease' as const,
      platformSongId: String(s.id),
      name: s.name,
      artists: (s.ar ?? []).map((a: any) => a.name),
      album: s.al?.name ?? '',
      durationMs: s.dt ?? 0,
      cover: s.al?.picUrl,
      vipOnly: s.fee === 1 || s.fee === 4,
      extra: {}
    }
  }

  async charts(cookies: Record<string, string>): Promise<ChartInfo[]> {
    const res = await this.request('/api/toplist/detail', {}, cookies)
    const list = res.json<any>()?.list ?? []
    return list.slice(0, 8).map((t: any) => ({ id: String(t.id), name: String(t.name) }))
  }

  async chartSongs(chartId: string, cookies: Record<string, string>): Promise<Track[]> {
    const res = await this.request('/api/v6/playlist/detail', { id: Number(chartId), n: 50, s: 8 }, cookies)
    const tracks = res.json<any>()?.playlist?.tracks ?? []
    return tracks.slice(0, 50).map((s: any) => this.mapSong(s))
  }

  async lyric(track: Track, cookies: Record<string, string>): Promise<string | null> {
    const res = await this.request(
      '/api/song/lyric',
      { id: Number(track.platformSongId), tv: -1, lv: -1, rv: -1, kv: -1, _nmclfl: 1 },
      cookies
    )
    return res.json<any>()?.lrc?.lyric ?? null
  }

  async getPlayUrl(track: Track, quality: Quality, cookies: Record<string, string>): Promise<PlayUrl | null> {
    const levels: Quality[] = ['lossless', 'exhigh', 'standard']
    const start = levels.indexOf(quality)
    for (const level of levels.slice(start)) {
      const res = await this.request(
        'song/enhance/player/url/v1',
        { ids: `[${track.platformSongId}]`, level, encodeType: 'flac' },
        cookies
      )
      const d = res.json<any>()?.data?.[0]
      if (!d?.url) continue
      return {
        url: String(d.url).replace(/^http:/, 'https:'),
        headers: { Referer: 'https://music.163.com/', 'User-Agent': UA },
        quality: level,
        bitrate: d.br,
        isTrial: !!d.freeTrialInfo,
        expiresAt: Date.now() + (d.expi ?? 1200) * 1000
      }
    }
    return null
  }
}
