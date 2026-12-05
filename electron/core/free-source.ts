/**
 * 免费解析备选音源：当未登录平台的 VIP 歌曲无法取址（或仅试听）时兜底。
 * 多 provider 轮询调度 + 失败冷却，避免单一站点触发反爬。
 * 仅供个人备用，不做大规模分发。
 *
 * 已验证协议：
 * - 歌曲海 gequhai：搜索页 → /play/{id} 取 cookie+play_id → POST /api/music → kuwo mp3
 * - MyFreeMP3：search.php?q= → library/{id}.html 取精确标题 → CDN m4a（需 Referer）
 * - vkeys(MelodyFetch 后端)：netease 按 id / tencent 搜索匹配 mid 后按数字 id 取址
 * - BugPk：按平台 id 直查（不稳定，best-effort）
 */
import { pfetch } from './net'
import type { Quality, Track } from '../platforms/types'

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

export interface FreeResult {
  url: string
  headers: Record<string, string>
  quality: Quality
  bitrate?: number
  isTrial: boolean
  source: string
  /** 地址有效期，代理层过期后自动重取 */
  ttlMs: number
}

interface FreeProvider {
  name: string
  resolve(track: Track): Promise<FreeResult | null>
}

/** 触发冷却的错误（429 / 网络异常 / 反爬） */
class CooldownError extends Error {}

const REQ_TIMEOUT = 9000
const COOLDOWN_MS = 60_000
const OVERALL_DEADLINE_MS = 26_000

function norm(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/[（(【\[].*?[)）】\]]/g, '')
    .replace(/[\s\-_·.,，。!！?？'"&/]/g, '')
}

const VERSION_RE = /live|cover|翻唱|原唱|dj|remix|伴奏|纯音乐|inst|acoustic|demo/

/** 分离字段匹配（歌曲海：歌名 / 歌手两列） */
function scoreSplit(title: string, artist: string, track: Track): number {
  const nt = norm(title)
  const na = norm(artist)
  const nn = norm(track.name)
  const nart = norm(track.artists.join(''))
  const nfirst = norm(track.artists[0] ?? '')
  if (!nt || !nn) return -1
  const nameOk = nt === nn || nt.includes(nn) || nn.includes(nt)
  if (!nameOk) return -1
  const artistOk = !nfirst || !na || na.includes(nfirst) || nfirst.includes(na) || na.includes(nart)
  let score = (nt === nn ? 3 : 1) + (artistOk ? 2 : 0)
  if (VERSION_RE.test(title.toLowerCase()) && !VERSION_RE.test(track.name.toLowerCase())) score -= 3
  return score
}

/** 合并标题匹配（MyFreeMP3：标题含歌手+歌名，顺序不定） */
function scoreCombined(combined: string, track: Track): number {
  const nc = norm(combined)
  const nn = norm(track.name)
  const nfirst = norm(track.artists[0] ?? '')
  if (!nc || !nn) return -1
  if (!(nc.includes(nn) || nn.includes(nc))) return -1
  const artistOk = !nfirst || nc.includes(nfirst)
  let score = (nc === nn + nfirst || nc === nfirst + nn ? 3 : 1) + (artistOk ? 2 : 0)
  if (VERSION_RE.test(combined.toLowerCase()) && !VERSION_RE.test(track.name.toLowerCase())) score -= 3
  return score
}

function pickBest<T>(items: T[], score: (item: T) => number): T | null {
  let best: T | null = null
  let bestScore = 0
  for (const it of items) {
    const s = score(it)
    if (s > bestScore) {
      bestScore = s
      best = it
    }
  }
  return best
}

function decodeEntities(s: string): string {
  return s
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .trim()
}

async function text(url: string, headers: Record<string, string> = {}): Promise<string> {
  const r = await pfetch(url, { headers: { 'User-Agent': UA, ...headers }, timeoutMs: REQ_TIMEOUT, redirect: 'follow' })
  if (r.status === 429 || r.status === 403) throw new CooldownError(`HTTP ${r.status}`)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}

/* ---------------- 歌曲海 ---------------- */
const gequhai: FreeProvider = {
  name: '歌曲海',
  async resolve(track) {
    const keyword = `${track.name} ${track.artists[0] ?? ''}`.trim()
    const searchHtml = await text(`https://www.gequhai.com/search?s=${encodeURIComponent(keyword)}`, {
      Referer: 'https://www.gequhai.com/'
    })
    const rows: { id: string; title: string; artist: string }[] = []
    const re = /<a href="\/play\/(\d+)"[^>]*>\s*([^<]*?)\s*<\/a>\s*<\/td>\s*<td[^>]*>\s*([^<]*?)\s*<\/td>/g
    let m: RegExpExecArray | null
    while ((m = re.exec(searchHtml))) {
      rows.push({ id: m[1], title: decodeEntities(m[2]), artist: decodeEntities(m[3]) })
    }
    const best = pickBest(rows, (r) => scoreSplit(r.title, r.artist, track))
    if (!best) return null

    const playUrl = `https://www.gequhai.com/play/${best.id}`
    const pageResp = await pfetch(playUrl, {
      headers: { 'User-Agent': UA, Referer: 'https://www.gequhai.com/' },
      timeoutMs: REQ_TIMEOUT,
      redirect: 'follow'
    })
    if (pageResp.status === 429 || pageResp.status === 403) throw new CooldownError(`HTTP ${pageResp.status}`)
    const setCookie = (pageResp.headers as any).getSetCookie?.() ?? []
    const cookie = (Array.isArray(setCookie) ? setCookie : [setCookie])
      .filter(Boolean)
      .map((c: string) => c.split(';')[0])
      .join('; ')
    const pageHtml = await pageResp.text()
    const playId = pageHtml.match(/window\.play_id = '([^']+)'/)?.[1]
    const mp3Type = pageHtml.match(/window\.mp3_type = (\d+)/)?.[1] ?? '0'
    if (!playId || mp3Type === '1') return null

    const apiResp = await pfetch('https://www.gequhai.com/api/music', {
      method: 'POST',
      headers: {
        'User-Agent': UA,
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'X-Requested-With': 'http',
        'X-Custom-Header': 'Key',
        Referer: playUrl,
        Origin: 'https://www.gequhai.com',
        Accept: 'application/json, text/javascript, */*; q=0.01',
        ...(cookie ? { Cookie: cookie } : {})
      },
      body: `id=${encodeURIComponent(playId)}&type=${mp3Type}`,
      timeoutMs: REQ_TIMEOUT
    })
    const j: any = await apiResp.json().catch(() => null)
    if (j?.code === 429) throw new CooldownError('429')
    if (j?.code !== 200 || !j?.data?.url) return null
    return {
      url: j.data.url as string,
      // kuwo 防盗链：带 gequhai Referer 会 403，仅用 UA（或空 Referer）
      headers: { 'User-Agent': UA },
      quality: 'exhigh',
      isTrial: false,
      source: '歌曲海',
      ttlMs: 5 * 60_000
    }
  }
}

/* ---------------- MyFreeMP3 ---------------- */
const myfreemp3: FreeProvider = {
  name: 'MyFreeMP3',
  async resolve(track) {
    const keyword = `${track.name} ${track.artists[0] ?? ''}`.trim()
    const searchHtml = await text(`https://myfreemp3ku.com/search.php?q=${encodeURIComponent(keyword)}`, {
      Referer: 'https://myfreemp3ku.com/'
    })
    const rows: { id: string; title: string }[] = []
    const re = /href="https:\/\/myfreemp3ku\.com\/library\/(\d+)\.html"[^>]*title="([^"]*)"/g
    let m: RegExpExecArray | null
    while ((m = re.exec(searchHtml))) {
      const title = decodeEntities(m[2]).replace(/\s*MP3歌曲免费下载\s*$/i, '')
      rows.push({ id: m[1], title })
    }
    const best = pickBest(rows, (r) => scoreCombined(r.title, track))
    if (!best) return null

    // 取播放页精确标题，保证 CDN 文件名一致
    const libHtml = await text(`https://myfreemp3ku.com/library/${best.id}.html`, {
      Referer: 'https://myfreemp3ku.com/'
    })
    const rawTitle = libHtml.match(/const escapedTitle = '([^']+)'/)?.[1]
    const title = decodeEntities(rawTitle ?? best.title)
    if (!title) return null
    const url = `https://cdn.m3u8.liyuncss.guoguo.org.cn/links/hiresmp3/news/${encodeURIComponent(title)}.m4a`
    const probe = await pfetch(url, {
      headers: { 'User-Agent': UA, Referer: 'https://myfreemp3ku.com/', Range: 'bytes=0-15' },
      timeoutMs: REQ_TIMEOUT
    })
    if (probe.status === 429 || probe.status === 403) throw new CooldownError(`HTTP ${probe.status}`)
    if (probe.status !== 200 && probe.status !== 206) return null
    await probe.body?.cancel?.().catch(() => undefined)
    return {
      url,
      headers: { 'User-Agent': UA, Referer: 'https://myfreemp3ku.com/' },
      quality: 'exhigh',
      isTrial: false,
      source: 'MyFreeMP3',
      ttlMs: 6 * 60 * 60_000
    }
  }
}

/* ---------------- vkeys (MelodyFetch 后端) ---------------- */
const vkeys: FreeProvider = {
  name: 'MelodyFetch',
  async resolve(track) {
    const headers = { 'User-Agent': UA, Accept: 'application/json, text/plain, */*' }
    if (track.platform === 'netease') {
      const id = track.platformSongId
      if (!/^\d+$/.test(id)) return null
      const r = await pfetch(`https://api.vkeys.cn/v2/music/netease?id=${id}`, { headers, timeoutMs: REQ_TIMEOUT })
      const j: any = await r.json().catch(() => null)
      if (j?.code === 503) throw new CooldownError('503')
      const url = j?.data?.url
      if (!url) return null
      return { url, headers: { 'User-Agent': UA }, quality: 'exhigh', isTrial: false, source: 'MelodyFetch', ttlMs: 5 * 60_000 }
    }
    if (track.platform === 'qq') {
      const keyword = `${track.name} ${track.artists[0] ?? ''}`.trim()
      const s = await pfetch(
        `https://api.vkeys.cn/v2/music/tencent?word=${encodeURIComponent(keyword)}&page=1&num=15`,
        { headers, timeoutMs: REQ_TIMEOUT }
      )
      const sj: any = await s.json().catch(() => null)
      if (sj?.code === 503) throw new CooldownError('503')
      const list: any[] = sj?.data ?? []
      const hit = list.find((x) => x?.mid === track.platformSongId)
      if (!hit?.id) return null
      const r = await pfetch(`https://api.vkeys.cn/v2/music/tencent?id=${hit.id}`, { headers, timeoutMs: REQ_TIMEOUT })
      const j: any = await r.json().catch(() => null)
      const url = j?.data?.url
      if (!url) return null
      const kbps = parseInt(String(j?.data?.kbps ?? ''), 10)
      return {
        url,
        headers: { 'User-Agent': UA },
        quality: 'standard',
        bitrate: Number.isFinite(kbps) ? kbps : undefined,
        isTrial: false,
        source: 'MelodyFetch',
        ttlMs: 5 * 60_000
      }
    }
    return null
  }
}

/* ---------------- BugPk (best-effort) ---------------- */
const bugpk: FreeProvider = {
  name: 'BugPk',
  async resolve(track) {
    const media = track.platform === 'qq' ? 'tencent' : track.platform === 'netease' ? 'netease' : 'kugou'
    const id = track.platformSongId
    if (!id) return null
    const r = await pfetch(`https://api.bugpk.com/api/music?id=${encodeURIComponent(id)}&media=${media}&type=song`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      timeoutMs: REQ_TIMEOUT
    })
    const j: any = await r.json().catch(() => null)
    if (!j?.url) return null
    return {
      url: j.url as string,
      headers: { 'User-Agent': UA },
      quality: 'exhigh',
      isTrial: false,
      source: 'BugPk',
      ttlMs: 5 * 60_000
    }
  }
}

const providers: FreeProvider[] = [gequhai, myfreemp3, vkeys, bugpk]
const cooldownUntil = new Map<string, number>()
let cursor = 0

/**
 * 轮询解析：每次调用旋转起始 provider，跳过冷却中的源，首个成功即返回。
 * 失败/429/网络异常的源进入 60s 冷却，避免反复撞击反爬。
 */
export async function resolveFree(track: Track): Promise<FreeResult | null> {
  const deadline = Date.now() + OVERALL_DEADLINE_MS
  const n = providers.length
  const start = cursor
  cursor = (cursor + 1) % n
  for (let k = 0; k < n; k++) {
    if (Date.now() > deadline) break
    const p = providers[(start + k) % n]
    const until = cooldownUntil.get(p.name) ?? 0
    if (until > Date.now()) continue
    try {
      const res = await p.resolve(track)
      if (res) return res
    } catch (e) {
      if (e instanceof CooldownError) {
        cooldownUntil.set(p.name, Date.now() + COOLDOWN_MS)
      } else {
        // 网络/解析异常也短暂冷却，避免连续失败拖慢兜底
        cooldownUntil.set(p.name, Date.now() + 15_000)
      }
    }
  }
  return null
}
