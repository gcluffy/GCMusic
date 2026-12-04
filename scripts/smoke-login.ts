/**
 * 登录协议冒烟测试（不依赖 Electron，直接跑适配器）：
 * 验证三平台二维码能真实生成、轮询返回"等待扫码"。
 * 运行: npm run smoke
 */
import { NeteaseAdapter } from '../electron/platforms/netease'
import { QQAdapter } from '../electron/platforms/qq'
import { KugouAdapter } from '../electron/platforms/kugou'

async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn()
    console.log(`[PASS] ${name}`)
  } catch (err: any) {
    console.error(`[FAIL] ${name}: ${err?.message ?? err}`)
    process.exitCode = 1
  }
}

async function main() {
  const netease = new NeteaseAdapter()
  const qq = new QQAdapter()
  const kugou = new KugouAdapter()

  await test('网易云: 生成二维码 + 轮询', async () => {
    const qr = await netease.createQrLogin()
    console.log(`  unikey=${qr.key.slice(0, 12)}… qr=${qr.qrDataUrl.length}B`)
    const poll = await netease.pollQrLogin(qr)
    console.log(`  poll=${poll.status}`)
    if (poll.status !== 'waiting') throw new Error(`预期 waiting，实际 ${poll.status}`)
  })

  await test('酷狗: 生成二维码 + 轮询', async () => {
    const qr = await kugou.createQrLogin()
    console.log(`  key=${qr.key.slice(0, 12)}… mid=${qr.extra?.mid?.slice(0, 10)}… qr=${qr.qrDataUrl.length}B`)
    const poll = await kugou.pollQrLogin(qr)
    console.log(`  poll=${poll.status} ${poll.message ?? ''}`)
    if (poll.status !== 'waiting') throw new Error(`预期 waiting，实际 ${poll.status}`)
  })

  await test('QQ音乐(QQ扫码): 生成二维码 + 轮询', async () => {
    const qr = await qq.createQrLogin('qq')
    console.log(`  qrsig=${qr.key.slice(0, 12)}… qr=${qr.qrDataUrl.length}B`)
    const poll = await qq.pollQrLogin(qr)
    console.log(`  poll=${poll.status}`)
    if (poll.status !== 'waiting') throw new Error(`预期 waiting，实际 ${poll.status}`)
  })

  await test('QQ音乐(微信扫码): 生成二维码 + 长轮询', async () => {
    const qr = await qq.createQrLogin('wx')
    console.log(`  uuid=${qr.key} qr=${qr.qrDataUrl.length}B`)
    const poll = await qq.pollQrLogin(qr)
    console.log(`  poll=${poll.status}`)
    if (poll.status !== 'waiting') throw new Error(`预期 waiting，实际 ${poll.status}`)
  })
}

void main()
