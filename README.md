# GCMusic

轻量级聚合音乐播放器（Windows 桌面客户端），同时接入 **酷狗音乐 / QQ音乐 / 网易云音乐**：一次搜索聚合三平台结果，扫码登录各自账号后可播放对应平台的会员/无损音源。个人自用项目。

## 功能

- **三平台扫码登录**：左下角「登录」入口，可只登录其中一家或两家，互不阻塞；凭证经 Windows DPAPI 加密后本地保存
- **聚合搜索**：一次输入同时搜索已登录平台（QQ音乐支持免登录匿名搜索），结果按来源标注、行内对齐展示；搜索历史支持单条删除与一键清空
- **我喜欢**：任意搜索/榜单结果一键收藏，本地持久化
- **排行榜**：各平台当前 Top50 榜单，同样可收藏、播放
- **播放**：默认最高音质、默认音量 10%；播放条点击封面进入全屏歌词页（NowPlaying），再点击退出
- **歌词**：全屏滚动歌词，字号 / 颜色 / 字体可在设置中调整
- **免费备选音源**：未登录平台或会员歌曲无官方音源时，自动轮询多个免费解析接口兜底（带冷却与限速，避免触发反爬）
- **设置**：
  - 快捷键：双击 F1 最小化窗口，再双击恢复（可配置）
  - 关闭行为：退出程序 或 最小化到系统托盘
  - 代理：开关 + 地址 + 账号密码
- **音频代理**：主进程转发音频流，绕过防盗链

## 技术栈

Electron 33 · electron-vite 2 · Vue 3 · TypeScript · Pinia · undici 6

界面为 ins 风浅色简约主题。

## 快速开始

```powershell
npm install
npm run dev        # 开发模式（热更新）
```

> 依赖要求：Node.js 20+（开发环境为 Node 24）；`undici` 必须保持 v6，勿升级到 v7。

### 类型检查

```powershell
npm run typecheck:node
npm run typecheck:web
```

### 打包 Windows 客户端

```powershell
# 打包前先退出正在运行的 GCMusic（否则 release 目录文件被占用）
Get-Process GCMusic -ErrorAction SilentlyContinue | Stop-Process -Force

$env:ELECTRON_BUILDER_BINARIES_MIRROR = 'https://npmmirror.com/mirrors/electron-builder-binaries/'
npm run dist
```

产物在 `release/`：NSIS 安装包 + 便携版（portable），免安装可直接运行 `release\win-unpacked\GCMusic.exe`。

## 目录结构

```
electron/            主进程
  main.ts            窗口 / 托盘 / 生命周期
  ipc.ts             IPC 通道
  preload.ts         渲染层桥接
  core/              音频代理、登录态/设置/收藏存储、免费源轮询、
                     音源解析、快捷键、限速器、托盘
  platforms/         平台适配层：kugou / qq / netease（统一接口）
src/                 渲染进程（Vue 3）
  views/             搜索 / 我喜欢 / 排行榜
  components/        播放条、全屏歌词、登录/设置弹窗、歌曲行等
  stores/            Pinia：player / search / favorites / session / settings
scripts/             登录冒烟测试、会话探针、托盘图标生成
DESIGN.md            设计文档（架构、数据模型、关键流程）
```

## 数据与隐私

- 登录凭证、设置、收藏均保存在本机 `%APPDATA%\gcmusic`，凭证使用 DPAPI 加密，不上传任何服务器
- 网络请求仅发往各音乐平台官方接口及免费备选解析接口，可在设置中配置代理

## 声明

本项目仅供个人学习与自用，不内置、不分发任何音乐内容。请支持正版音乐，尊重各平台服务条款与版权；免费解析接口仅作最后兜底，稳定性不作保证。

## 相关文档

- [DESIGN.md](DESIGN.md)：总体架构、统一数据模型、扫码登录 / 聚合搜索 / 无源换源等关键流程
