/**
 * 生成托盘/窗口图标 PNG（32x32 与 16x16）：圆角方块 + 白色音符。
 * 运行: node scripts/make-tray-icon.mjs
 */
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'

function crc32(buf) {
  let c
  const table = []
  for (let n = 0; n < 256; n++) {
    c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  let crc = 0xffffffff
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function png(size, pixel) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1)
    raw[row] = 0
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x, y, size)
      const o = row + 1 + x * 4
      raw[o] = r
      raw[o + 1] = g
      raw[o + 2] = b
      raw[o + 3] = a
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

function inRoundRect(x, y, s, r) {
  const m = s * 0.06
  const x0 = m, y0 = m, x1 = s - m, y1 = s - m
  if (x < x0 || y < y0 || x > x1 || y > y1) return false
  const cx = Math.min(Math.max(x, x0 + r), x1 - r)
  const cy = Math.min(Math.max(y, y0 + r), y1 - r)
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r || (x >= x0 + r && x <= x1 - r) || (y >= y0 + r && y <= y1 - r)
}

function pixel(x, y, s) {
  const r = s * 0.22
  if (!inRoundRect(x, y, s, r)) return [0, 0, 0, 0]
  // 渐变蓝底
  const t = y / s
  const bg = [Math.round(79 + t * 20), Math.round(140 - t * 30), 255, 255]
  // 音符：两个圆头 + 斜梁 + 双干
  const u = x / s, v = y / s
  const head1 = (u - 0.34) ** 2 + (v - 0.68) ** 2 <= 0.11 ** 2
  const head2 = (u - 0.66) ** 2 + (v - 0.62) ** 2 <= 0.11 ** 2
  const stem1 = u >= 0.40 && u <= 0.45 && v >= 0.30 && v <= 0.68
  const stem2 = u >= 0.72 && u <= 0.77 && v >= 0.24 && v <= 0.62
  const beam = v >= 0.24 && v <= 0.34 && u >= 0.40 && u <= 0.77 && v <= 0.34 - (u - 0.40) * 0.16 + 0.10 && v >= 0.24 - (u - 0.40) * 0.16 + 0.06
  if (head1 || head2 || stem1 || stem2 || beam) return [255, 255, 255, 255]
  return bg
}

mkdirSync('electron/assets', { recursive: true })
writeFileSync('electron/assets/tray.png', png(32, pixel))
writeFileSync('electron/assets/icon.png', png(64, pixel))
console.log('icons written')
