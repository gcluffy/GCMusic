/** 轻量 HTTP 封装：统一超时、cookie 注入与 set-cookie 收集。仅依赖 Node 内置 fetch。 */

export interface HttpRequestOptions {
  method?: 'GET' | 'POST'
  headers?: Record<string, string>
  cookies?: Record<string, string>
  body?: string
  timeoutMs?: number
  redirect?: 'follow' | 'manual' | 'error'
}

export interface HttpResponse {
  status: number
  headers: Headers
  body: Buffer
  setCookies: Record<string, string>
  text(): string
  json<T = any>(): T
}

export function cookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${v}`)
    .join('; ')
}

export function parseSetCookies(list: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of list) {
    const first = line.split(';')[0]
    const eq = first.indexOf('=')
    if (eq <= 0) continue
    const name = first.slice(0, eq).trim()
    const value = first.slice(eq + 1).trim()
    if (value === '' || value === 'deleted') continue
    out[name] = value
  }
  return out
}

export class HttpTimeoutError extends Error {
  constructor(url: string) {
    super(`请求超时: ${url}`)
    this.name = 'HttpTimeoutError'
  }
}

export async function http(url: string, opts: HttpRequestOptions = {}): Promise<HttpResponse> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 15000)
  const headers: Record<string, string> = { ...opts.headers }
  if (opts.cookies && Object.keys(opts.cookies).length > 0) {
    headers['Cookie'] = cookieHeader(opts.cookies)
  }
  let res: Response
  try {
    res = await fetch(url, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body,
      redirect: opts.redirect ?? 'follow',
      signal: controller.signal
    })
  } catch (err: any) {
    if (err?.name === 'AbortError') throw new HttpTimeoutError(url)
    throw err
  } finally {
    clearTimeout(timer)
  }
  const body = Buffer.from(await res.arrayBuffer())
  const setCookieList =
    typeof (res.headers as any).getSetCookie === 'function'
      ? (res.headers as any).getSetCookie()
      : []
  return {
    status: res.status,
    headers: res.headers,
    body,
    setCookies: parseSetCookies(setCookieList),
    text: () => body.toString('utf8'),
    json: <T = any>() => JSON.parse(body.toString('utf8')) as T
  }
}
