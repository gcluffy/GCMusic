/**
 * QQ音乐适配器
 * 协议参考: luren-dc/QQMusicApi
 * 支持两种扫码方式: 微信扫码(wx, 默认) / QQ扫码(qq)
 * 凭证: musicid + musickey（cookie 形态 qqmusic_uin / qqmusic_key / qm_keyst）
 */
import { randomUUID, createHash } from 'node:crypto'
import QRCode from 'qrcode'
import { http, HttpTimeoutError } from './http'
import type { PlatformAdapter, QrSession, QrPollResult, UserInfo, Track, PlayUrl, Quality, ChartInfo } from './types'

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
const MUSICU = 'https://u.y.qq.com/cgi-bin/musicu.fcg'
const MUSICS = 'https://u.y.qq.com/cgi-bin/musics.fcg'

/* QQ 音乐客户端 zzc 签名：musics.fcg 需携带 sign，匿名搜索据此放行 */
const ZZC_P1 = [23, 14, 6, 36, 16, 7, 19]
const ZZC_P2 = [16, 1, 32, 12, 19, 27, 8, 5]
const ZZC_SC = [89, 39, 179, 150, 218, 82, 58, 252, 177, 52, 186, 123, 120, 64, 242, 133, 143, 161, 121, 179]
function zzcSign(payload: string): string {
  const hex = createHash('sha1').update(payload, 'utf8').digest('hex').toUpperCase()
  const part1 = ZZC_P1.map((i) => hex[i]).join('')
  const part2 = ZZC_P2.map((i) => hex[i]).join('')
  const part3 = Buffer.alloc(20)
  for (let i = 0; i < ZZC_SC.length; i++) part3[i] = ZZC_SC[i] ^ parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  const b64 = part3.toString('base64').replace(/[\\/+=]/g, '')
  return `zzc${part1}${b64}${part2}`.toLowerCase()
}
const WX_APPID = 'wx48db31d50e334801'

function hash33(s: string, h = 0): number {
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) + h + s.charCodeAt(i)
  }
  return 2147483647 & h
}

interface Credential {
  musicid: number
  musickey: string
  refresh_key?: string
  login_type?: number
  encrypt_uin?: string
  openid?: string
  unionid?: string
  refresh_token?: string
  access_token?: string
  expired_at?: number
  str_musicid?: string
  musickey_create_time?: number
  key_expires_in?: number
}

function extractCredential(reqData: any): Credential | null {
  const candidates = [reqData, reqData?.data]
  for (const c of candidates) {
    if (c && c.musickey && c.musicid) {
      return {
        musicid: Number(c.musicid),
        musickey: String(c.musickey),
        refresh_key: c.refresh_key,
        login_type: c.loginType ?? (String(c.musickey).startsWith('W_X') ? 1 : 2),
        encrypt_uin: c.encryptUin,
        openid: c.openid,
        unionid: c.unionid,
        refresh_token: c.refresh_token,
        access_token: c.access_token,
        expired_at: Number(c.expired_at ?? 0),
        str_musicid: c.str_musicid,
        musickey_create_time: Number(c.musickeyCreateTime ?? 0),
        key_expires_in: Number(c.keyExpiresIn ?? 0)
      }
    }
  }
  return null
}

function credentialToCookies(c: Credential): Record<string, string> {
  return {
    uin: String(c.musicid),
    qqmusic_uin: String(c.musicid),
    qm_keyst: c.musickey,
    qqmusic_key: c.musickey,
    musicid: String(c.musicid),
    musickey: c.musickey,
    refresh_key: c.refresh_key ?? '',
    login_type: String(c.login_type ?? 0),
    encrypt_uin: c.encrypt_uin ?? '',
    openid: c.openid ?? '',
    unionid: c.unionid ?? '',
    refresh_token: c.refresh_token ?? '',
    access_token: c.access_token ?? '',
    expired_at: String(c.expired_at ?? 0),
    str_musicid: c.str_musicid ?? '',
    musickey_create_time: String(c.musickey_create_time ?? 0),
    key_expires_in: String(c.key_expires_in ?? 0)
  }
}

export function cookiesToCredential(cookies: Record<string, string>): Credential | null {
  const musicid = Number(cookies.musicid || cookies.qqmusic_uin || 0)
  const musickey = cookies.musickey || cookies.qqmusic_key || cookies.qm_keyst || ''
  if (!musicid || !musickey) return null
  return {
    musicid,
    musickey,
    refresh_key: cookies.refresh_key,
    login_type: Number(cookies.login_type || 0),
    encrypt_uin: cookies.encrypt_uin,
    openid: cookies.openid,
    unionid: cookies.unionid,
    refresh_token: cookies.refresh_token,
    access_token: cookies.access_token,
    expired_at: Number(cookies.expired_at || 0),
    str_musicid: cookies.str_musicid,
    musickey_create_time: Number(cookies.musickey_create_time || 0),
    key_expires_in: Number(cookies.key_expires_in || 0)
  }
}

export class QQAdapter implements PlatformAdapter {
  readonly platform = 'qq' as const
  private guid = randomUUID().replace(/-/g, '')

  private searchId(): string {
    const e = Math.floor(Math.random() * 20) + 1
    return String(
      e * 18014398509481984 + Math.floor(Math.random() * 4194304) * 4294967296 + (Date.now() % 86400000)
    )
  }

  private async musicu(
    module: string,
    method: string,
    param: Record<string, unknown>,
    opts: { credential?: Credential | null; extraComm?: Record<string, unknown> } = {}
  ): Promise<{ code: number; data?: any }> {
    const cred = opts.credential ?? null
    const gtk = cred?.musickey ? hash33(cred.musickey, 5381) : 5381
    const comm: Record<string, unknown> = {
      ct: 24,
      cv: 4747474,
      format: 'json',
      inCharset: 'utf-8',
      outCharset: 'utf-8',
      notice: 0,
      platform: 'yqq.json',
      needNewCode: 1,
      chid: '0',
      uin: cred?.musicid ?? 0,
      g_tk: gtk,
      g_tk_new_20200303: gtk,
      ...opts.extraComm
    }
    const cookies: Record<string, string> = cred
      ? {
          uin: String(cred.musicid),
          qqmusic_uin: String(cred.musicid),
          qm_keyst: cred.musickey,
          qqmusic_key: cred.musickey
        }
      : {}
    const res = await http(MUSICU, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Referer: 'https://y.qq.com/',
        Origin: 'https://y.qq.com',
        'User-Agent': UA
      },
      cookies,
      body: JSON.stringify({ comm, req: { module, method, param } }),
      timeoutMs: 15000
    })
    const body = res.json<any>()
    const req = body?.req ?? body?.req_1 ?? {}
    return { code: req.code ?? body?.code ?? -1, data: req.data }
  }

  /** 桌面端公参（ct19/cv2201/guid）+ zzc 签名走 musics.fcg：匿名搜索可稳定返回结果 */
  private async musicuDesktop(
    module: string,
    method: string,
    param: Record<string, unknown>,
    cred: Credential | null
  ): Promise<{ code: number; data?: any }> {
    const gtk = cred?.musickey ? hash33(cred.musickey, 5381) : 5381
    const comm: Record<string, unknown> = {
      ct: 19,
      cv: 2201,
      chid: '0',
      uin: cred?.musicid ?? 0,
      g_tk: gtk,
      guid: this.guid.toUpperCase()
    }
    const cookies: Record<string, string> = cred
      ? {
          uin: String(cred.musicid),
          qqmusic_uin: String(cred.musicid),
          qm_keyst: cred.musickey,
          qqmusic_key: cred.musickey
        }
      : {}
    const bodyStr = JSON.stringify({ comm, req: { module, method, param } })
    const res = await http(`${MUSICS}?_=${Date.now()}&sign=${zzcSign(bodyStr)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Referer: 'https://y.qq.com/',
        Origin: 'https://y.qq.com',
        'User-Agent': UA
      },
      cookies,
      body: bodyStr,
      timeoutMs: 15000
    })
    const body = res.json<any>()
    const req = body?.req ?? body?.req_1 ?? {}
    return { code: req.code ?? body?.code ?? -1, data: req.data }
  }

  async createQrLogin(mode: string = 'wx'): Promise<QrSession> {
    if (mode === 'qq') return this.createQQQr()
    return this.createWxQr()
  }

  private async createWxQr(): Promise<QrSession> {
    const params = new URLSearchParams({
      appid: WX_APPID,
      redirect_uri: 'https://y.qq.com/portal/wx_redirect.html?login_type=2&surl=https://y.qq.com/',
      response_type: 'code',
      scope: 'snsapi_login',
      state: 'STATE',
      href: 'https://y.qq.com/mediastyle/music_v17/src/css/popup_wechat.css#wechat_redirect'
    })
    const page = await http(`https://open.weixin.qq.com/connect/qrconnect?${params}`, {
      headers: { 'User-Agent': UA },
      timeoutMs: 15000
    })
    const match = page.text().match(/uuid=(.+?)"/)
    if (!match) throw new Error('QQ音乐(微信)二维码获取失败: 未找到 uuid')
    const uuid = match[1]
    const img = await http(`https://open.weixin.qq.com/connect/qrcode/${uuid}`, {
      headers: { 'User-Agent': UA, Referer: 'https://open.weixin.qq.com/connect/qrconnect' },
      timeoutMs: 15000
    })
    return {
      key: uuid,
      mode: 'wx',
      qrDataUrl: `data:image/jpeg;base64,${img.body.toString('base64')}`
    }
  }

  private async createQQQr(): Promise<QrSession> {
    const params = new URLSearchParams({
      appid: '716027609',
      e: '2',
      l: 'M',
      s: '3',
      d: '72',
      v: '4',
      t: String(Math.random()),
      daid: '383',
      pt_3rd_aid: '100497308'
    })
    const res = await http(`https://ssl.ptlogin2.qq.com/ptqrshow?${params}`, {
      headers: { 'User-Agent': UA, Referer: 'https://xui.ptlogin2.qq.com/' },
      timeoutMs: 15000
    })
    const qrsig = res.setCookies.qrsig
    if (!qrsig) throw new Error('QQ音乐(QQ)二维码获取失败: 未返回 qrsig')
    return {
      key: qrsig,
      mode: 'qq',
      qrDataUrl: `data:image/png;base64,${res.body.toString('base64')}`,
      extra: { qrsig }
    }
  }

  async pollQrLogin(session: QrSession): Promise<QrPollResult> {
    if (session.mode === 'qq') return this.pollQQQr(session)
    return this.pollWxQr(session)
  }

  private async pollWxQr(session: QrSession): Promise<QrPollResult> {
    let text: string
    try {
      const res = await http(
        `https://lp.open.weixin.qq.com/connect/l/qrconnect?uuid=${session.key}&_=${Date.now()}`,
        {
          headers: { 'User-Agent': UA, Referer: 'https://open.weixin.qq.com/' },
          timeoutMs: 40000
        }
      )
      text = res.text()
    } catch (err) {
      if (err instanceof HttpTimeoutError) return { status: 'waiting' }
      throw err
    }
    const match = text.match(/window\.wx_errcode=(\d+);window\.wx_code='([^']*)'/)
    if (!match) return { status: 'waiting' }
    const errcode = Number(match[1])
    switch (errcode) {
      case 408:
        return { status: 'waiting' }
      case 404:
        return { status: 'scanned', message: '已扫码，请在手机确认' }
      case 402:
        return { status: 'expired', message: '二维码已过期' }
      case 403:
        return { status: 'refused', message: '已取消登录' }
      case 405: {
        const wxCode = match[2]
        if (!wxCode) return { status: 'expired', message: '未获取到微信授权码' }
        const req = await this.musicu(
          'music.login.LoginServer',
          'Login',
          { code: wxCode, strAppid: WX_APPID },
          { extraComm: { tmeLoginType: 1 } }
        )
        const cred = extractCredential(req.data)
        if (req.code !== 0 || !cred) {
          return { status: 'expired', message: `QQ音乐登录失败(code=${req.code})` }
        }
        return { status: 'success', cookies: credentialToCookies(cred) }
      }
      default:
        return { status: 'waiting' }
    }
  }

  private async pollQQQr(session: QrSession): Promise<QrPollResult> {
    const qrsig = session.extra?.qrsig ?? session.key
    const params = new URLSearchParams({
      u1: 'https://graph.qq.com/oauth2.0/login_jump',
      ptqrtoken: String(hash33(qrsig)),
      ptredirect: '0',
      h: '1',
      t: '1',
      g: '1',
      from_ui: '1',
      ptlang: '2052',
      action: `0-0-${Date.now()}`,
      js_ver: '20102616',
      js_type: '1',
      pt_uistyle: '40',
      aid: '716027609',
      daid: '383',
      pt_3rd_aid: '100497308',
      has_onekey: '1'
    })
    const res = await http(`https://ssl.ptlogin2.qq.com/ptqrlogin?${params}`, {
      headers: { 'User-Agent': UA, Referer: 'https://xui.ptlogin2.qq.com/' },
      cookies: { qrsig },
      timeoutMs: 15000
    })
    const cb = res.text().match(/ptuiCB\((.*?)\)/)
    if (!cb) return { status: 'waiting' }
    const args = [...cb[1].matchAll(/'((?:\\.|[^'])*)'/g)].map((m) => m[1])
    const code = args[0]
    switch (code) {
      case '66':
        return { status: 'waiting' }
      case '67':
        return { status: 'scanned', message: '已扫码，请在手机确认' }
      case '65':
        return { status: 'expired', message: '二维码已过期' }
      case '68':
        return { status: 'refused', message: '已取消登录' }
      case '0': {
        const url = args[2] ?? ''
        const sigx = url.match(/[?&]ptsigx=(.+?)&s_url/)?.[1]
        const uin = url.match(/[?&]uin=(.+?)&service/)?.[1]
        if (!sigx || !uin) return { status: 'expired', message: '登录凭证解析失败' }
        const cred = await this.authorizeQQQr(uin, sigx)
        if (!cred) return { status: 'expired', message: 'QQ音乐授权失败，请重试' }
        return { status: 'success', cookies: credentialToCookies(cred) }
      }
      default:
        return { status: 'waiting' }
    }
  }

  private async authorizeQQQr(uin: string, sigx: string): Promise<Credential | null> {
    const checkParams = new URLSearchParams({
      uin,
      pttype: '1',
      service: 'ptqrlogin',
      nodirect: '0',
      ptsigx: sigx,
      s_url: 'https://graph.qq.com/oauth2.0/login_jump',
      ptlang: '2052',
      ptredirect: '100',
      aid: '716027609',
      daid: '383',
      j_later: '0',
      low_login_hour: '0',
      regmaster: '0',
      pt_login_type: '3',
      pt_aid: '0',
      pt_aaid: '16',
      pt_light: '0',
      pt_3rd_aid: '100497308'
    })
    const check = await http(`https://ssl.ptlogin2.graph.qq.com/check_sig?${checkParams}`, {
      headers: { 'User-Agent': UA, Referer: 'https://xui.ptlogin2.qq.com/' },
      redirect: 'manual',
      timeoutMs: 15000
    })
    const pskey = check.setCookies.p_skey
    if (!pskey) return null

    const form = new URLSearchParams({
      response_type: 'code',
      client_id: '100497308',
      redirect_uri: 'https://y.qq.com/portal/wx_redirect.html?login_type=1&surl=https://y.qq.com/',
      scope: 'get_user_info,get_app_friends',
      state: 'state',
      switch: '',
      from_ptlogin: '1',
      src: '1',
      update_auth: '1',
      openapi: '1010_1030',
      g_tk: String(hash33(pskey, 5381)),
      auth_time: String(Date.now()),
      ui: randomUUID()
    })
    const authorize = await http('https://graph.qq.com/oauth2.0/authorize', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': UA,
        Referer: 'https://xui.ptlogin2.qq.com/'
      },
      cookies: check.setCookies,
      body: form.toString(),
      redirect: 'manual',
      timeoutMs: 15000
    })
    const location = authorize.headers.get('location') ?? ''
    const codeMatch = location.match(/code=([^&]+)/)
    if (!codeMatch) return null

    const req = await this.musicu(
      'QQConnectLogin.LoginServer',
      'QQLogin',
      { code: codeMatch[1] },
      { extraComm: { tmeLoginType: 2 } }
    )
    if (req.code !== 0) return null
    return extractCredential(req.data)
  }

  async validateSession(cookies: Record<string, string>): Promise<UserInfo | null> {
    const cred = cookiesToCredential(cookies)
    if (!cred) return null
    // musickey 过期时 vip_login_base 仍返回 code 0（全零字段），必须用 GetLoginUserInfo 判定
    const login = await this.musicu('music.UserInfo.userInfoServer', 'GetLoginUserInfo', {}, { credential: cred })
    if (login.code !== 0) return null
    const req = await this.musicu('VipLogin.VipLoginInter', 'vip_login_base', {}, { credential: cred })
    const d = req.code === 0 ? (req.data ?? {}) : {}
    const vip =
      (d.svip ?? 0) > 0 || (d.star ?? 0) > 0 || (d.ystar ?? 0) > 0 ||
      (d.userinfo?.svip ?? 0) > 0 || (d.userinfo?.star ?? 0) > 0 ||
      Number(d.vip_type ?? d.vipType ?? 0) > 0 || !!d.identity?.length
    return {
      userId: String(cred.musicid),
      nickname: login.data?.nickname || d.userinfo?.nickname || d.nickname || undefined,
      vip,
      vipLabel: vip ? ((d.svip ?? 0) > 0 || (d.userinfo?.svip ?? 0) > 0 ? '超级会员' : '绿钻') : undefined
    }
  }

  /**
   * musickey 过期后自动刷新（协议参考 luren-dc/QQMusicApi refresh_credential）。
   * 微信登录(type 1)需要 openid/refresh_token/unionid；QQ登录(type 2)需要 openid/access_token/refresh_token。
   * 旧版登录态未保存这些字段时无法刷新，返回 null 由 UI 引导重新扫码。
   */
  async refreshSession(cookies: Record<string, string>): Promise<Record<string, string> | null> {
    const cred = cookiesToCredential(cookies)
    if (!cred?.refresh_key || !cred.openid || !cred.refresh_token) return null
    const param: Record<string, unknown> =
      cred.login_type === 1
        ? {
            openid: cred.openid,
            refresh_token: cred.refresh_token,
            str_musicid: cred.str_musicid || String(cred.musicid),
            musickey: cred.musickey,
            unionid: cred.unionid ?? '',
            refresh_key: cred.refresh_key,
            loginMode: 2
          }
        : {
            openid: cred.openid,
            access_token: cred.access_token ?? '',
            refresh_token: cred.refresh_token,
            expired_in: cred.expired_at ?? 0,
            musicid: cred.musicid,
            musickey: cred.musickey,
            refresh_key: cred.refresh_key,
            loginMode: 2
          }
    const req = await this.musicu('music.login.LoginServer', 'Login', param, {
      credential: cred,
      extraComm: { tmeLoginType: cred.login_type }
    })
    if (req.code !== 0) return null
    const fresh = extractCredential(req.data)
    if (!fresh) return null
    // 刷新响应可能不回传 openid 等字段，保留旧值
    const merged: Credential = {
      ...cred,
      ...fresh,
      openid: fresh.openid || cred.openid,
      unionid: fresh.unionid || cred.unionid,
      refresh_token: fresh.refresh_token || cred.refresh_token,
      access_token: fresh.access_token || cred.access_token,
      expired_at: fresh.expired_at || cred.expired_at,
      str_musicid: fresh.str_musicid || cred.str_musicid
    }
    return credentialToCookies(merged)
  }

  async search(keyword: string, page: number, cookies: Record<string, string>): Promise<Track[]> {
    let cred = cookiesToCredential(cookies)
    const param = {
      searchid: this.searchId(),
      query: keyword,
      page_num: page,
      num_per_page: 30,
      search_type: 0,
      highlight: false,
      grp: true
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const req = await this.musicuDesktop('music.search.SearchCgiService', 'DoSearchForQQMusicDesktop', param, cred)
      // code 0 即成功（空列表代表确实无结果）；非 0 多为风控/凭证失效，重试或刷新
      if (req.code === 0) {
        const list = req.data?.body?.song?.list ?? []
        return list.map((s: any) => this.mapSong(s))
      }
      if (attempt === 0 && cred && this.refreshSession) {
        try {
          const fresh = await this.refreshSession(cookies)
          if (fresh) cred = cookiesToCredential(fresh)
        } catch {
          // 刷新失败继续按匿名重试
        }
      }
      if (attempt < 2) await new Promise((r) => setTimeout(r, 600 * (attempt + 1)))
    }
    throw new Error('QQ音乐搜索暂时受限，请稍后重试')
  }

  private mapSong(s: any): Track {
      const albumMid = s.album?.mid ?? ''
      return {
        uid: `qq:${s.mid}`,
        platform: 'qq' as const,
        platformSongId: s.mid,
        name: String(s.name ?? s.title ?? '').replace(/<\/?em>/g, ''),
        artists: (s.singer ?? []).map((a: any) => a.name),
        album: s.album?.name ?? '',
        durationMs: (s.interval ?? 0) * 1000,
        cover: albumMid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${albumMid}.jpg` : undefined,
        vipOnly: (s.pay?.pay_play ?? 0) === 1,
        extra: { mediaMid: s.file?.media_mid ?? '' }
      }
  }

  async charts(): Promise<ChartInfo[]> {
    const req = await this.musicu('music.musicToplist.Toplist', 'GetAll', {}, {})
    const d = req.data ?? {}
    const groups = d.group ?? d.groupList ?? []
    const out: ChartInfo[] = []
    for (const g of groups) {
      const subs = g.toplist ?? g.subgroup ?? []
      for (const sub of subs) {
        const id = sub?.topId ?? sub?.id
        const name = sub?.title ?? sub?.name
        if (id != null && name) out.push({ id: String(id), name: String(name) })
      }
    }
    if (out.length) return out.slice(0, 8)
    return [
      { id: '26', name: '热歌榜' },
      { id: '27', name: '新歌榜' },
      { id: '62', name: '飙升榜' },
      { id: '4', name: '流行指数榜' }
    ]
  }

  async chartSongs(chartId: string): Promise<Track[]> {
    const req = await this.musicu(
      'music.musicToplist.Toplist',
      'GetDetail',
      { topId: Number(chartId), offset: 0, num: 50, withTags: false },
      {}
    )
    if (req.code !== 0) return []
    const d = req.data ?? {}
    const list = d.songInfoList ?? d.songList ?? d.songs ?? []
    return list.slice(0, 50).map((s: any) => this.mapSong(s))
  }

  async lyric(track: Track): Promise<string | null> {
    const req = await this.musicu(
      'music.musichallSong.PlayLyricInfo',
      'GetPlayLyricInfo',
      {
        songMid: track.platformSongId,
        crypt: 0,
        qrc: 0,
        qrc_t: 0,
        trans: 0,
        trans_t: 0,
        roma: 0,
        roma_t: 0,
        lrc_t: 0,
        type: 0,
        needSingingAnnotations: false
      },
      {}
    )
    if (req.code !== 0) return null
    const lyric = req.data?.lyric
    if (!lyric) return null
    try {
      return Buffer.from(String(lyric), 'base64').toString('utf8')
    } catch {
      return null
    }
  }

  async getPlayUrl(track: Track, quality: Quality, cookies: Record<string, string>): Promise<PlayUrl | null> {
    const cred = cookiesToCredential(cookies)
    const mid = track.platformSongId
    const mediaMid = track.extra?.mediaMid || mid
    const tiers: { q: Quality; prefix: string; ext: string; useMedia: boolean }[] = [
      { q: 'lossless', prefix: 'F000', ext: '.flac', useMedia: true },
      { q: 'exhigh', prefix: 'M800', ext: '.mp3', useMedia: false },
      { q: 'standard', prefix: 'M500', ext: '.mp3', useMedia: false }
    ]
    const start = tiers.findIndex((t) => t.q === quality)
    for (const tier of tiers.slice(start)) {
      const filename = tier.useMedia
        ? `${tier.prefix}${mediaMid}${tier.ext}`
        : `${tier.prefix}${mid}${mid}${tier.ext}`
      const req = await this.musicu(
        'music.vkey.GetVkey',
        'UrlGetVkey',
        {
          uin: String(cred?.musicid ?? 0),
          filename: [filename],
          guid: this.guid,
          songmid: [mid],
          songtype: [0],
          ctx: 0
        },
        { credential: cred }
      )
      if (req.code !== 0) continue
      const info = req.data?.midurlinfo?.[0]
      if (!info?.purl) continue
      const sip = (req.data?.sip ?? []).find((s: string) => s.startsWith('https')) ?? 'https://isure.stream.qqmusic.qq.com/'
      return {
        url: sip + info.purl,
        headers: { Referer: 'https://y.qq.com/', 'User-Agent': UA },
        quality: tier.q,
        isTrial: false,
        expiresAt: Date.now() + (req.data?.expiration ?? 3600) * 1000
      }
    }
    return null
  }
}
