/**
 * 酷狗音乐适配器
 * 协议参考: MakcRe/KuGouMusicApi (web 签名登录)
 * 登录: login-user.kugou.com/v2/qrcode -> /v2/get_userinfo_qrcode (status 4 直接返回 token)
 */
import { createHash, randomUUID } from 'node:crypto'
import QRCode from 'qrcode'
import { http } from './http'
import type { PlatformAdapter, QrSession, QrPollResult, UserInfo } from './types'

const WEB_SALT = 'NVPh5oo715z5DIWAeQlhMDsWXXQV4hwt'
const ANDROID_SALT = 'OIlwieks28dk2k092lksi2UIkp'
const APPID = 1005
const SRCAPPID = 2919
const CLIENTVER = 20489
const UA = 'Android15-1070-11083-46-0-DiscoveryDRADProtocol-wifi'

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

export class KugouAdapter implements PlatformAdapter {
  readonly platform = 'kugou' as const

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
}
