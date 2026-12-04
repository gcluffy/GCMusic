/**
 * 酷狗音乐适配器
 * 协议参考: MakcRe/KuGouMusicApi (web 签名登录)
 * 登录: login-user.kugou.com/v2/qrcode -> /v2/get_userinfo_qrcode (status 4 直接返回 token)
 */
import { createHash, randomUUID, publicEncrypt, constants, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import QRCode from 'qrcode'
import { http } from './http'
import { deviceStore } from '../core/device-store'
import type { PlatformAdapter, QrSession, QrPollResult, UserInfo, Track, PlayUrl, Quality, ChartInfo } from './types'

const WEB_SALT = 'NVPh5oo715z5DIWAeQlhMDsWXXQV4hwt'
const ANDROID_SALT = 'OIlwieks28dk2k092lksi2UIkp'
const APPID = 1005
const SRCAPPID = 2919
const CLIENTVER = 20489
const UA = 'Android15-1070-11083-46-0-DiscoveryDRADProtocol-wifi'
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
const RSA_PEM = `-----BEGIN PUBLIC KEY-----\nMIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDIAG7QOELSYoIJvTFJhMpe1s/gbjDJX51HBNnEl5HXqTW6lQ7LC8jr9fWZTwusknp+sVGzwd40MwP6U5yDE27M/X1+UR4tvOGOqp94TJtQ1EPnWGWXngpeIW5GxoQGao1rmYWAu6oi1z9XkChrsUdC6DJE5E221wf/4WLFxwAtRQIDAQAB\n-----END PUBLIC KEY-----`

function md5(text: string): string {
  return createHash('md5').update(text, 'utf8').digest('hex')
}

/** web 签名: md5(盐 + 排序后的 "key=value" 串 + body + 盐)，注意排序对象是拼接后的整串 */
function signWeb(params: Record<string, string | number>, data = ''): string {
  const str = Object.keys(params)
    .map((k) => `${k}=${params[k]}`)
    .sort()
    .join('')
  return md5(`${WEB_SALT}${str}${data}${WEB_SALT}`)
}

/** android 签名: md5(盐 + 按 key 排序的 "key=value" 串 + body + 盐) */
function signAndroid(params: Record<string, string | number>, data = ''): string {
  const str = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('')
  return md5(`${ANDROID_SALT}${str}${data}${ANDROID_SALT}`)
}

function guidToMid(guid: string): string {
  return BigInt('0x' + md5(guid)).toString(10)
}

function defaultParams(mid: string, cookies: Record<string, string> = {}): Record<string, string | number> {
  const params: Record<string, string | number> = {
    dfid: cookies.dfid || '-',
    mid,
    uuid: '-',
    appid: APPID,
    clientver: CLIENTVER,
    clienttime: Math.floor(Date.now() / 1000)
  }
  if (cookies.token) params.token = cookies.token
  if (cookies.userid && cookies.userid !== '0') params.userid = cookies.userid
  return params
}

function deviceHeaders(mid: string, clienttime: string | number): Record<string, string> {
  return {
    'User-Agent': UA,
    dfid: '-',
    clienttime: String(clienttime),
    mid,
    'kg-rc': '1',
    'kg-thash': '5d816a0',
    'kg-rec': '1',
    'kg-rf': 'B9EDA08A64250DEFFBCADDEE00F8F25F'
  }
}

function toQuery(params: Record<string, string | number>): string {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&')
}

function aesEncryptBody(data: unknown): { key: string; str: string } {
  const key = Math.random().toString(36).slice(2, 8).toLowerCase()
  const digest = md5(key)
  const cipher = createCipheriv('aes-128-cbc', Buffer.from(digest.slice(0, 16)), Buffer.from(digest.slice(16, 32)))
  return {
    key,
    str: Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]).toString('base64')
  }
}

function aesDecryptBody(str: string, key: string): any {
  const digest = md5(key)
  const decipher = createDecipheriv('aes-128-cbc', Buffer.from(digest.slice(0, 16)), Buffer.from(digest.slice(16, 32)))
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(str, 'base64')), decipher.final()]).toString('utf8'))
}

export class KugouAdapter implements PlatformAdapter {
  readonly platform = 'kugou' as const
  private deviceMid = guidToMid(randomUUID())
  private dfidPromise: Promise<string> | null = null
  private rankCache: any[] | null = null

  /**
   * 获取 dfid（取播放地址必需）：
   * 本地缓存优先 → 注册设备 → 随机 dfid 兜底（注册接口被风控时实测仍可用）。
   * 成功后持久化，避免每次运行重复注册触发风控。
   */
  private obtainDfid(): Promise<string> {
    if (!this.dfidPromise) {
      this.dfidPromise = (async () => {
        const saved = deviceStore.get().dfid
        if (saved) return saved
        const registered = await this.registerDeviceRequest().catch(() => null)
        const dfid = registered || randomBytes(12).toString('hex').toUpperCase()
        deviceStore.save({ dfid })
        return dfid
      })().catch((err) => {
        this.dfidPromise = null
        throw err
      })
    }
    return this.dfidPromise
  }

  /** 注册设备请求；风控返回空 data 时返回 null，由上层走随机兜底 */
  private async registerDeviceRequest(): Promise<string | null> {
    const guid = randomUUID()
    const dataMap = {
      availableRamSize: 4983533568, availableRomSize: 48114719, availableSDSize: 48114717,
      basebandVer: '', batteryLevel: 100, batteryStatus: 3, brand: 'Redmi', buildSerial: 'unknown',
      device: 'marble', imei: guid, imsi: '', manufacturer: 'Xiaomi', uuid: guid,
      accelerometer: false, accelerometerValue: '', gravity: false, gravityValue: '',
      gyroscope: false, gyroscopeValue: '', light: false, lightValue: '',
      magnetic: false, magneticValue: '', orientation: false, orientationValue: '',
      pressure: false, pressureValue: '', step_counter: false, step_counterValue: '',
      temperature: false, temperatureValue: ''
    }
    const aes = aesEncryptBody(dataMap)
    const p = publicEncrypt(
      { key: RSA_PEM, padding: constants.RSA_PKCS1_PADDING },
      Buffer.from(JSON.stringify({ aes: aes.key, uid: 0, token: '' }))
    ).toString('hex')
    const params: Record<string, string | number> = {
      ...defaultParams(this.deviceMid),
      part: 1, platid: 1, p
    }
    params.signature = signAndroid(params, aes.str)
    const res = await http(`https://userservice.kugou.com/risk/v3/r_register_dev?${toQuery(params)}`, {
      method: 'POST',
      headers: { ...deviceHeaders(this.deviceMid, params.clienttime), 'Content-Type': 'text/plain' },
      body: aes.str,
      timeoutMs: 15000
    })
    let body: any
    try {
      body = aesDecryptBody(res.body.toString('base64'), aes.key)
    } catch {
      return null
    }
    return body?.status === 1 && body?.data?.dfid ? String(body.data.dfid) : null
  }

  async createQrLogin(): Promise<QrSession> {
    const mid = guidToMid(randomUUID())
    const params: Record<string, string | number> = {
      ...defaultParams(mid),
      appid: 1014,
      type: 1,
      plat: 4,
      qrcode_txt: `https://h5.kugou.com/apps/loginQRCode/html/index.html?appid=${APPID}&`,
      srcappid: SRCAPPID
    }
    params.signature = signWeb(params)
    const res = await http(`https://login-user.kugou.com/v2/qrcode?${toQuery(params)}`, {
      headers: deviceHeaders(mid, params.clienttime),
      timeoutMs: 15000
    })
    const body = res.json<any>()
    const key = body?.data?.qrcode
    if (body?.status !== 1 || !key) {
      throw new Error(`酷狗二维码获取失败: ${JSON.stringify(body).slice(0, 200)}`)
    }
    const url = `https://h5.kugou.com/apps/loginQRCode/html/index.html?qrcode=${key}`
    return {
      key,
      qrDataUrl: await QRCode.toDataURL(url, { width: 220, margin: 1 }),
      extra: { mid }
    }
  }

  async pollQrLogin(session: QrSession): Promise<QrPollResult> {
    const mid = session.extra?.mid ?? ''
    const params: Record<string, string | number> = {
      ...defaultParams(mid),
      plat: 4,
      appid: APPID,
      srcappid: SRCAPPID,
      qrcode: session.key
    }
    params.signature = signWeb(params)
    const res = await http(`https://login-user.kugou.com/v2/get_userinfo_qrcode?${toQuery(params)}`, {
      headers: deviceHeaders(mid, params.clienttime),
      timeoutMs: 15000
    })
    const body = res.json<any>()
    if (body?.status !== 1) {
      return { status: 'waiting', message: body?.error_code ? `error_code=${body.error_code}` : undefined }
    }
    const data = body.data ?? {}
    switch (Number(data.status)) {
      case 0:
        return { status: 'expired', message: '二维码已过期' }
      case 1:
        return { status: 'waiting' }
      case 2:
        return { status: 'scanned', message: '已扫码，请在手机确认' }
      case 4: {
        if (!data.token || !data.userid) return { status: 'expired', message: '登录成功但未返回凭证' }
        return {
          status: 'success',
          cookies: {
            token: String(data.token),
            userid: String(data.userid),
            mid,
            KUGOU_API_MID: mid,
            dfid: '-'
          }
        }
      }
      default:
        return { status: 'waiting' }
    }
  }

  async validateSession(cookies: Record<string, string>): Promise<UserInfo | null> {
    if (!cookies.token || !cookies.userid) return null
    const mid = cookies.mid || cookies.KUGOU_API_MID || guidToMid(randomUUID())
    const params: Record<string, string | number> = {
      ...defaultParams(mid, cookies),
      busi_type: 'concept'
    }
    params.signature = signAndroid(params)
    const res = await http(`https://kugouvip.kugou.com/v1/get_union_vip?${toQuery(params)}`, {
      headers: deviceHeaders(mid, params.clienttime),
      cookies: { token: cookies.token, userid: cookies.userid, mid, KUGOU_API_MID: mid },
      timeoutMs: 15000
    })
    const body = res.json<any>()
    if (body?.status !== 1) return null
    const d = body.data ?? {}
    const vip = Boolean(d.is_vip ?? d.vip_type ?? d.svip ?? d.star ?? false) || Number(d.vip_type ?? 0) > 0
    return {
      userId: String(cookies.userid),
      nickname: d.nickname || d.user_name || undefined,
      vip,
      vipLabel: vip ? '酷狗VIP' : undefined
    }
  }

  async search(keyword: string, page: number, cookies: Record<string, string>): Promise<Track[]> {
    const mid = cookies.mid || cookies.KUGOU_API_MID || this.deviceMid
    const params: Record<string, string | number> = {
      ...defaultParams(mid, cookies),
      keyword, page, pagesize: 30, platform: 'AndroidFilter',
      iscorrection: 1, privilegefilter: 0, area_code: 1, dopicfull: 1
    }
    params.signature = signAndroid(params)
    const res = await http(`https://gateway.kugou.com/v2/search/song?${toQuery(params)}`, {
      headers: { ...deviceHeaders(mid, params.clienttime), 'x-router': 'complexsearch.kugou.com' },
      cookies,
      timeoutMs: 15000
    })
    const body = res.json<any>()
    if (body?.status !== 1) return []
    return (body.data?.lists ?? []).map((s: any) => this.mapSong(s))
  }

  private mapSong(s: any): Track {
    return {
      uid: `kugou:${String(s.FileHash).toLowerCase()}`,
      platform: 'kugou' as const,
      platformSongId: String(s.FileHash).toLowerCase(),
      name: s.SongName ?? '',
      artists: String(s.SingerName ?? '').split(',').map((x: string) => x.trim()).filter(Boolean),
      album: s.AlbumName ?? '',
      durationMs: (s.Duration ?? 0) * 1000,
      cover: s.Image ? String(s.Image).replace('{size}', '400') : undefined,
      vipOnly: Number(s.PayType ?? 0) >= 3,
      extra: {
        albumAudioId: String(s.MixSongID ?? s.Audioid ?? 0),
        albumId: String(s.AlbumID ?? 0)
      }
    }
  }

  async charts(cookies: Record<string, string>): Promise<ChartInfo[]> {
    const mid = cookies.mid || cookies.KUGOU_API_MID || this.deviceMid
    const params: Record<string, string | number> = {
      ...defaultParams(mid, cookies),
      plat: 2, withsong: 1, parentid: 0
    }
    params.signature = signAndroid(params)
    const res = await http(`https://gateway.kugou.com/ocean/v6/rank/list?${toQuery(params)}`, {
      headers: deviceHeaders(mid, params.clienttime),
      cookies,
      timeoutMs: 15000
    })
    const body = res.json<any>()
    const list = body?.data?.info ?? body?.data?.list ?? body?.data?.lists ?? []
    this.rankCache = list
    return list.slice(0, 8).map((r: any) => ({ id: String(r.rankid), name: String(r.rankname) }))
  }

  async chartSongs(chartId: string, cookies: Record<string, string>): Promise<Track[]> {
    const mid = cookies.mid || cookies.KUGOU_API_MID || this.deviceMid
    if (!this.rankCache) await this.charts(cookies).catch(() => [])
    const rank = (this.rankCache ?? []).find((r: any) => String(r.rankid) === chartId)
    const dataMap = {
      show_portrait_mv: 1, show_type_total: 1, filter_original_remarks: 1, area_code: 1,
      pagesize: 50, rank_cid: Number(rank?.rank_cid ?? 0), type: 1, page: 1, rank_id: Number(chartId)
    }
    const bodyStr = JSON.stringify(dataMap)
    const params: Record<string, string | number> = { ...defaultParams(mid, cookies) }
    params.signature = signAndroid(params, bodyStr)
    const res = await http(`https://gateway.kugou.com/openapi/kmr/v2/rank/audio?${toQuery(params)}`, {
      method: 'POST',
      headers: { ...deviceHeaders(mid, params.clienttime), 'Content-Type': 'application/json', 'kg-tid': '369' },
      cookies,
      body: bodyStr,
      timeoutMs: 15000
    })
    const body = res.json<any>()
    const list = body?.data?.songlist ?? body?.data?.lists ?? []
    return list.slice(0, 50).map((s: any) => this.mapRankSong(s))
  }

  /** 榜单接口（rank/audio）的歌曲结构与搜索不同，单独映射 */
  private mapRankSong(s: any): Track {
    const hash = String(s.audio_info?.hash_128 ?? s.deprecated?.hash ?? '').toLowerCase()
    const artists = Array.isArray(s.authors) && s.authors.length
      ? s.authors.map((a: any) => a.author_name).filter(Boolean)
      : String(s.author_name ?? '').split(',').map((x: string) => x.trim()).filter(Boolean)
    return {
      uid: `kugou:${hash}`,
      platform: 'kugou' as const,
      platformSongId: hash,
      name: s.songname ?? '',
      artists,
      album: s.album_info?.album_name ?? '',
      durationMs: Number(s.audio_info?.duration_128 ?? s.deprecated?.duration ?? 0),
      cover: s.album_info?.sizable_cover
        ? String(s.album_info.sizable_cover).replace('{size}', '400')
        : undefined,
      vipOnly: Number(s.deprecated?.pay_type ?? 0) >= 3,
      extra: {
        albumAudioId: String(s.album_audio_id ?? 0),
        albumId: String(s.album_id ?? 0)
      }
    }
  }

  async lyric(track: Track, cookies: Record<string, string>): Promise<string | null> {
    const mid = cookies.mid || cookies.KUGOU_API_MID || this.deviceMid
    const searchParams: Record<string, string | number> = {
      album_audio_id: Number(track.extra?.albumAudioId ?? 0),
      appid: APPID,
      clientver: CLIENTVER,
      duration: track.durationMs,
      hash: track.platformSongId,
      keyword: `${track.name} ${track.artists[0] ?? ''}`.trim(),
      lrctxt: 1,
      man: 'no'
    }
    // 实测歌词搜索也要求 android 签名，缺失时服务端返回空体（x-kg-errcode 20010）
    searchParams.signature = signAndroid(searchParams)
    const sres = await http(`https://lyrics.kugou.com/v1/search?${toQuery(searchParams)}`, {
      headers: { 'User-Agent': UA },
      timeoutMs: 15000
    })
    const cand = sres.json<any>()?.candidates?.[0]
    if (!cand?.id || !cand?.accesskey) return null
    const params: Record<string, string | number> = {
      ...defaultParams(mid, cookies),
      ver: 1, client: 'android', id: String(cand.id), accesskey: String(cand.accesskey),
      fmt: 'lrc', charset: 'utf8'
    }
    params.signature = signAndroid(params)
    const res = await http(`https://lyrics.kugou.com/download?${toQuery(params)}`, {
      headers: deviceHeaders(mid, params.clienttime),
      cookies,
      timeoutMs: 15000
    })
    const content = res.json<any>()?.content
    if (!content) return null
    try {
      return Buffer.from(String(content), 'base64').toString('utf8')
    } catch {
      return null
    }
  }

  async getPlayUrl(track: Track, quality: Quality, cookies: Record<string, string>): Promise<PlayUrl | null> {
    const dfid = await this.obtainDfid()
    const mid = cookies.mid || cookies.KUGOU_API_MID || this.deviceMid
    const hash = track.platformSongId.toLowerCase()
    const tiers: { q: Quality; value: string | number }[] = [
      { q: 'lossless', value: 'flac' },
      { q: 'exhigh', value: 320 },
      { q: 'standard', value: 128 }
    ]
    const start = tiers.findIndex((t) => t.q === quality)
    for (const tier of tiers.slice(start)) {
      const params: Record<string, string | number> = {
        ...defaultParams(mid, cookies),
        dfid,
        album_id: Number(track.extra?.albumId ?? 0),
        area_code: 1,
        hash,
        ssa_flag: 'is_fromtrack',
        version: 11430,
        page_id: 151369488,
        quality: tier.value,
        album_audio_id: Number(track.extra?.albumAudioId ?? 0),
        behavior: 'play',
        pid: 2,
        cmd: 26,
        pidversion: 3001,
        IsFreePart: 0,
        ppage_id: '463467626,350369493,788954147',
        cdnBackup: 1,
        module: '',
        clientver: 11430
      }
      params.key = md5(`${hash}57ae12eb6890223e355ccfcb74edf70d${params.appid}${mid}${cookies.userid || 0}`)
      params.signature = signAndroid(params)
      const res = await http(`https://gateway.kugou.com/v5/url?${toQuery(params)}`, {
        headers: { ...deviceHeaders(mid, params.clienttime), dfid, 'x-router': 'trackercdn.kugou.com' },
        cookies: { ...cookies, dfid, mid, KUGOU_API_MID: mid },
        timeoutMs: 15000
      })
      const body = res.json<any>()
      if (body?.errcode === 20028) {
        // 风控要求重新注册设备：丢弃旧 dfid，重新获取后重试一次
        this.dfidPromise = null
        deviceStore.clearDfid()
        const fresh = await this.obtainDfid()
        params.dfid = fresh
        params.signature = signAndroid(params)
        const retry = await http(`https://gateway.kugou.com/v5/url?${toQuery(params)}`, {
          headers: { ...deviceHeaders(mid, params.clienttime), dfid: fresh, 'x-router': 'trackercdn.kugou.com' },
          cookies: { ...cookies, dfid: fresh, mid, KUGOU_API_MID: mid },
          timeoutMs: 15000
        })
        const rb = retry.json<any>()
        if (rb?.status === 1) {
          const parsed = this.parseUrl(rb, track, tier.q)
          if (parsed) return parsed
        }
        continue
      }
      if (body?.status !== 1) continue
      const parsed = this.parseUrl(body, track, tier.q)
      if (parsed) return parsed
    }
    return null
  }

  private parseUrl(body: any, track: Track, quality: Quality): PlayUrl | null {
    // v5/url 实测返回扁平结构（url/backupUrl 直接在顶层），兼容 data 包裹两种形态
    const d = body?.data ?? body ?? {}
    const raw = Array.isArray(d.url) ? d.url[0] : d.url
    const backup = Array.isArray(d.backupUrl) ? d.backupUrl[0] : d.backupUrl
    const url = raw || backup
    if (!url) return null
    const endMs = d.hash_offset?.end_ms ?? 0
    const isTrial = endMs > 0 && track.durationMs > 0 && endMs < track.durationMs - 5000
    return {
      url: String(url),
      // 注意：http 音频地址不能带 https Referer，Electron net 会以 ERR_BLOCKED_BY_CLIENT 拦截
      headers: { 'User-Agent': BROWSER_UA },
      quality,
      bitrate: d.bitrate,
      isTrial,
      expiresAt: Date.now() + 15 * 60 * 1000
    }
  }
}
