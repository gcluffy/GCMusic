# GCMusic 聚合音乐播放器 · 设计文档

> 版本：v0.1（MVP 设计） · 日期：2026-12-04
> 定位：Windows 桌面客户端，个人自用。聚合酷狗音乐、QQ音乐、网易云音乐，三平台同时扫码登录（均为 VIP 账号），统一搜索与播放。

## 1. 目标与边界

### MVP 目标（最小闭环）

1. 三平台独立扫码登录，登录态持久化，重启免扫码，失效可检测并提示重扫。
2. 聚合搜索：一次输入，并行搜三家，结果合并去重展示。
3. 播放闭环：播放/暂停、上一首/下一首、进度条、音量、播放队列。
4. 无源自动换源：当前平台拿不到完整音源时，自动在另外两家匹配同名歌曲兜底。
5. 音质选择：VIP 账号可选 标准 / 高品 / 无损（各平台实际可得为准）。

### 明确不做（后续版本再议）

- 我的歌单拉取、收藏、跨平台歌单聚合
- 滚动歌词、桌面歌词、迷你模式、全局快捷键
- 下载/缓存音源到本地（版权风险，仅在线流式播放）
- 公开分发、多用户、对外提供服务（仅个人自用）

## 2. 技术选型

| 层 | 选型 | 理由 |
| --- | --- | --- |
| 桌面壳 | Electron | 主进程即 Node 后端，三平台逆向接口生态全在 JS，无需 sidecar |
| 前端 | Vue 3 + TypeScript + Vite + Pinia | 播放器状态集中管理，生态成熟 |
| 平台接口 | 自研适配层，参考 NeteaseCloudMusicApi（延续分支）、QQMusicApi、KuGouMusicApi 的协议实现 | 不直接挂整包依赖，按需移植协议代码，接口失效可单点修复 |
| Cookie 存储 | Electron `safeStorage`（Windows DPAPI 加密）+ 本地 JSON | 登录态敏感，不落明文 |
| 设置/缓存 | electron-store（JSON） | MVP 数据量小，不引入 SQLite |
| 音频通道 | 自定义协议 `gcmedia://`（`protocol.handle` 流式转发） | 主进程带 Referer/UA/Cookie 请求真实音源，绕开 CORS 与防盗链，无需开本地 HTTP 端口 |

## 3. 总体架构

```
┌─────────────────────────────────────────────────────┐
│ Renderer（Vue3 UI）                                  │
│  登录页(三码并列) │ 聚合搜索 │ 播放条 │ 播放队列      │
└───────────────▲─────────────────────────────────────┘
                │ IPC（contextBridge，白名单通道）
┌───────────────┴─────────────────────────────────────┐
│ Main Process（Node）                                 │
│                                                      │
│  ┌────────────── 平台适配层（统一接口） ────────────┐ │
│  │ netease.ts     qq.ts        kugou.ts            │ │
│  │ · QR登录/轮询  · 搜索  · 取播放URL  · 登录态检测 │ │
│  └──────────────────────┬──────────────────────────┘ │
│                         │                            │
│  SessionStore（DPAPI加密cookie，按平台隔离）          │
│  SourceResolver（聚合去重 + 无源换源决策）            │
│  AudioProxy（gcmedia:// 流式转发，注入防盗链头）      │
│  Settings/Cache（electron-store）                    │
└─────────────────────────────────────────────────────┘
          │ HTTPS（各平台 Web/App 接口）
   网易云 API   QQ音乐 API   酷狗 API
```

### 平台适配层统一接口

```ts
interface PlatformAdapter {
  readonly platform: 'netease' | 'qq' | 'kugou'

  // 登录
  createQrLogin(): Promise<{ key: string; qrImage: string }>  // 二维码内容/图片
  pollQrLogin(key: string): Promise<QrStatus>                  // 待扫/已扫/成功(带cookie)/过期
  validateSession(): Promise<UserInfo | null>                  // 启动时校验cookie是否有效

  // 内容
  search(keyword: string, page: number): Promise<Track[]>
  getPlayUrl(track: Track, quality: Quality): Promise<PlayUrl | null>
  // PlayUrl: { url, headers, quality, bitrate, isTrial, expiresAt }
}
```

每个平台一个独立模块，签名/加密算法（网易 weapi/eapi、QQ musicu.fcg 签名、酷狗 signature）各自内聚。任何一家接口变更，只改对应文件。

## 4. 统一数据模型

```ts
interface Track {
  uid: string            // `${platform}:${platformSongId}`
  platform: Platform
  platformSongId: string // 网易:id / QQ:mid / 酷狗:hash
  name: string
  artists: string[]
  album: string
  durationMs: number
  cover?: string
  vipOnly: boolean       // 搜索结果标记的付费属性
  qualities: Quality[]   // 该平台声明可选的音质档位
}

// 聚合去重后的"一首歌"，含多平台候选源
interface SongGroup {
  key: string            // normalize(name) + artists[0] + duration桶
  candidates: Track[]    // 按换源优先级排序
}
```

## 5. 关键流程

### 5.1 三平台扫码登录（可并行，互不阻塞）

统一节奏：`取key → 渲染二维码 → 2s间隔轮询 → 成功拿cookie → DPAPI加密落盘 → validateSession确认`。

| 平台 | 协议要点 | 关键cookie |
| --- | --- | --- |
| 网易云 | weapi `qrcode/unikey` 取 key，二维码内容为 `music.163.com/login?codekey=KEY`，轮询 `qrcode/client/login`（800过期/801等待/802已扫/803成功） | `MUSIC_U` |
| QQ音乐 | musicu.fcg `music.login.LoginServer.GetQRCode` 取码，`CheckQRCode` 轮询（协议细节以 QQMusicApi 实现为准） | `uin`、`qm_keyst` |
| 酷狗 | 登录服务取 qrcode key，二维码指向酷狗 H5 确认页，轮询 check 接口（以 KuGouMusicApi 实现为准） | `token`、`userid` |

设计约束：

- 登录页三码并列，各自独立状态机（加载/待扫/已扫待确认/成功/过期刷新）。
- 轮询带超时上限（约2分钟）自动刷新二维码；窗口隐藏时暂停轮询。
- 启动时对三家并行 `validateSession`，失效的平台在 UI 上标红提示重扫，不阻塞已登录平台的使用。
- 请求频控：每平台串行请求队列 + 最小间隔，避免触发风控。

### 5.2 聚合搜索与去重

1. 关键词并行发往三平台（`Promise.allSettled`，单家失败/超时不影响整体，UI 按平台列显示加载态）。
2. 归一化合并：`歌名去空格/括号后缀 + 首艺人 + 时长±3s` 视为同一首，生成 `SongGroup`。
3. 展示合并结果，每行标注可用平台徽标；点开可手动选平台版本（现场版/翻唱时长不同会自然分开）。

### 5.3 播放与无源换源（核心）

```
点击播放 SongGroup
   │
   ▼
按优先级取候选源（默认：网易云 → QQ → 酷狗，可在设置调整）
   │
   ▼
getPlayUrl(track, quality)
   ├─ 拿到完整URL → gcmedia:// 流式播放
   ├─ null / isTrial / 403 / 播放报错
   │       └→ 自动切下一候选源（UI提示"已换源至QQ音乐"）
   └─ 三源全失败 → 标记该曲不可播，跳过并toast说明原因
```

- 播放 URL 有时效（QQ vkey、酷狗 URL 均会过期），AudioProxy 收到 403/过期时通知主进程重新取址并无缝续播（记录进度偏移）。
- 换源匹配在播放时二次确认：目标平台用 `歌名+艺人` 快速搜索并按时长校验，防止搜到翻唱。
- 音质策略：默认"最高可得"，按所选档位向下降级（无损→高品→标准），全程只对 VIP 账号请求 VIP 档位。

### 5.4 音频代理（防盗链）

- Renderer 中 `<audio src="gcmedia://{uid}?quality=...">`。
- 主进程 `protocol.handle('gcmedia')`：解析 uid → 查/取真实 URL → 以平台专属请求头（QQ：特定 Referer/UA；酷狗：UA；网易：Referer + Cookie）发起流式请求，透传 Range 支持拖动进度。
- URL 缓存内存级（含 expiresAt），避免每次拖动都重新取址。

## 6. UI 结构（MVP）

```
┌──────────────────────────────────────────────┐
│ 侧栏          │  主区                         │
│ ─ 搜索        │  [搜索框]                     │
│ ─ 登录/账号   │  聚合结果列表                  │
│               │  歌名 · 艺人 · 时长 · 平台徽标 │
│               │                              │
│               ├──────────────────────────────┤
│               │ 播放条：封面 曲名 | ⏮ ▶ ⏭      │
│               │ 进度─────●── 音量 音质 队列    │
└──────────────────────────────────────────────┘
登录页：三张二维码并列，各自状态与"刷新"按钮
队列抽屉：当前播放列表，可删可点，显示实际音源平台
```

## 7. 目录结构

```
GCMusic/
├─ electron/
│  ├─ main.ts               # 窗口、协议注册、IPC路由
│  ├─ preload.ts            # contextBridge 白名单API
│  ├─ platforms/
│  │  ├─ types.ts           # PlatformAdapter / Track / PlayUrl
│  │  ├─ netease/           # 协议+加密(weapi/eapi)+适配器
│  │  ├─ qq/                # musicu.fcg 签名+适配器
│  │  └─ kugou/             # 签名+适配器
│  ├─ core/
│  │  ├─ session-store.ts   # DPAPI加密cookie存取
│  │  ├─ source-resolver.ts # 聚合去重、换源决策
│  │  ├─ audio-proxy.ts     # gcmedia:// 流式转发
│  │  └─ rate-limiter.ts    # 按平台频控
│  └─ ipc.ts
├─ src/                     # Vue3 前端
│  ├─ views/  SearchView / LoginView
│  ├─ components/  PlayerBar / QueueDrawer / QrCard / TrackRow
│  └─ stores/  player.ts / session.ts / search.ts
├─ package.json
└─ DESIGN.md
```

## 8. 里程碑

| 阶段 | 内容 | 验收标准 |
| --- | --- | --- |
| M1 骨架+登录 ✅ | Electron+Vue 工程、三平台 QR 登录、cookie 加密持久化、启动校验 | 三码同屏各自扫码成功；重启免登录；cookie 失效有提示 |
| M2 搜索+播放 ✅ | 聚合搜索去重、gcmedia 代理、播放条与队列全功能 | 三家各能搜到并完整播放一首 VIP 歌曲；拖动进度正常 |
| M3 换源+打磨 ✅ | 无源/失效自动换源、音质选择与降级、错误提示、频控 | 人为屏蔽一家后播放不中断；URL 过期自动续播 |

验收记录（2026-12-05）：酷狗 VIP 登录态下《晴天》无损 FLAC 完整播放（非试听，进度/时长正常）；
聚合搜索合并酷狗+QQ 同曲、网易云匿名源独立成组；QQ musickey 过期被正确识别并引导重扫，
凭证含 openid/refresh_token 后支持自动刷新；酷狗 dfid 持久化+注册风控随机兜底；
音频代理修复 http 地址误带 https Referer 被 Electron 拦截的问题；IPC 传参解包 Vue 响应式代理。

## 9. 风险与对策

| 风险 | 对策 |
| --- | --- |
| 平台接口变更/风控 | 适配层单点隔离；协议实现对照活跃开源分支；请求频控+真实设备参数 |
| VIP 高音质（Hi-Res/全景声）走 App 私有协议，Web 协议可能只到无损 | MVP 承诺到无损档；更高音质列为后续增强（网易 eapi 等） |
| 播放 URL 时效与防盗链升级 | AudioProxy 统一处理 403 重取+进度续播；请求头集中在各适配器维护 |
| 版权与合规 | 仅个人自用、仅在线流式播放、不落盘音源、不公开分发 |

## 10. 待确认项（不阻塞 M1）

- 换源默认优先级（当前假设：网易云 → QQ → 酷狗）
- 是否需要开机记住上次播放队列（当前假设：记住）

