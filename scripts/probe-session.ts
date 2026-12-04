/**
 * 真实登录态验证（必须在 Electron 内运行，DPAPI 才能解密）：
 *   npx esbuild scripts/probe-session.ts --bundle --platform=node --external:electron --format=cjs --outfile=scripts/probe-session.cjs
 *   npx electron scripts/probe-session.cjs
 */
import { app, net } from 'electron'

app.setName('gcmusic')

async function main(): Promise<void> {
  const { sessionStore } = await import('../electron/core/session-store')
  const { NeteaseAdapter } = await import('../electron/platforms/netease')
  const { QQAdapter, cookiesToCredential } = await import('../electron/platforms/qq')
  const { KugouAdapter } = await import('../electron/platforms/kugou')
  const adapters: Record<string, any> = {
    netease: new NeteaseAdapter(),
    qq: new QQAdapter(),
    kugou: new KugouAdapter()
  }

  for (const p of ['netease', 'qq', 'kugou'] as const) {
    const saved = sessionStore.get(p)
    if (!saved) {
      console.log(`[${p}] 未登录，跳过`)
      continue
    }
    const a = adapters[p]
    try {
      const user = await a.validateSession(saved.cookies)
      console.log(`[${p}] user =`, JSON.stringify(user))

      if (p === 'qq') {
        const cred = cookiesToCredential(saved.cookies)
        const raw = await a.musicu('VipLogin.VipLoginInter', 'vip_login_base', {}, { credential: cred })
        console.log('[qq] vip_login_base raw =', JSON.stringify(raw).slice(0, 1500))
      }

      const tracks = await a.search('晴天', 1, saved.cookies)
      console.log(`[${p}] search count =`, tracks.length, 'first =', JSON.stringify(tracks[0] ?? null).slice(0, 400))
      if (!tracks.length) continue

      const url = await a.getPlayUrl(tracks[0], 'lossless', saved.cookies)
      console.log(
        `[${p}] playUrl =`,
        url ? JSON.stringify({ ...url, url: url.url.slice(0, 140) }) : 'null'
      )
      if (url) {
        const resp = await net.fetch(url.url, { headers: { ...url.headers, Range: 'bytes=0-1023' } })
        const buf = Buffer.from(await resp.arrayBuffer())
        console.log(
          `[${p}] fetch status =`, resp.status,
          'type =', resp.headers.get('content-type'),
          'range =', resp.headers.get('content-range'),
          'bytes =', buf.length,
          'magic =', buf.subarray(0, 4).toString('hex')
        )
      }
    } catch (e: any) {
      console.error(`[${p}] ERROR`, e?.message ?? e)
    }
  }
}

app.whenReady().then(async () => {
  try {
    await main()
  } catch (e) {
    console.error(e)
  } finally {
    app.quit()
  }
})
