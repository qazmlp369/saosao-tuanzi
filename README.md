# 扫扫团子（SaoSao TuanZi）v2.0.1

面向 **Windows 10 / 11（64 位）** 的安全、可还原 C 盘清理与瘦身桌面工具（Electron 35 + Three.js）。无广告、无后台常驻，坚持「只读扫描白名单、4 重红线硬拦截、先确认再执行」原则，同时提供双原创 Q 版搭档、资源管理器实景定位动画与 3D 舞者彩蛋。

- **在线交互演示与介绍页**：https://qazmlp369.github.io/my-products-site/apps/c-drive-cleaner/
- **开源协议**：MIT License

---

## 核心功能

### 1. 临时缓存清理（4 重红线安全边界）
- **安全白名单（默认勾选）**：24 小时前的用户临时文件（明确临时后缀白名单，不碰工程备份与配置）、系统缩略图/图标缓存、Edge / Chrome / Firefox 网页静态缓存、诊断与崩溃日志、Electron 应用升级残留（`SquirrelTemp`）。
- **谨慎可选（默认不勾选）**：DirectX 着色器缓存（`D3DSCache`）、`npm` / `pip` / `Yarn` 离线包缓存（自动跳过 `.pnpm-store`）。
- **全盘绝对保护禁区（硬编码拦截）**：Windows 系统目录、`Program Files`、个人桌面/文档/下载/云盘、`DockerData`、`JianyingPro Drafts`、`.git`、`node_modules`、浏览器账号 Cookie/密码/书签/历史记录，以及 `.vhdx` / `.kdbx` / `.key` / `.pem` / `.sys` 等高危文件。
- **双速删除引擎**：清理确认弹窗支持自由选择：
  - **移入 Windows 回收站（推荐 · 可还原）**：120 项微批 Win32 `SHFileOperationW`（`FOF_ALLOWUNDO`）高速送入回收站，占用文件自动隔离报错；
  - **彻底永久删除（24 路并发 · 极速）**：适合海量零碎缓存，跳过回收站直接释放空间。

### 2. C 盘瘦身（大文件安全转存 + 高占用软件排行）
- 扫描 C 盘个人常用目录（下载、桌面、文档、视频、图片）中的大文件，支持按体积阈值（50 MB / 100 MB / 300 MB / 500 MB）筛选。
- **三步防丢跨盘转存协议**：流式复制到 D 盘（自动重名编号防覆盖）→ 严格核对字节一致 → 校验无误后才将 C 盘源文件移入回收站，杜绝剪切中断丢数据；亦支持直接将勾选大文件移入回收站。
- 内置 **C 盘高占用软件排行**（BarList 可视化占比）与一键直达系统应用卸载页，避免粗暴移动注册表绑定程序导致软件损坏。

### 3. 空文件夹整理
- 3×2 Bento 目录卡片自由勾选或添加自定义目录，自动折叠嵌套空目录树；
- 自动保护系统目录、`.git`、`node_modules` 与软链接，并在清理前实时二次复核目录依然为空后移入回收站。

### 4. 双主题视觉与陪伴体验
- **云境极光（浅色） / 黑曜霓虹（深色）** 顶栏一键切换，配 SVG 环形磁盘仪表盘与无界光环伴侣舱；
- **双原创男性 Q 版角色**：**星澈 · 清理特工** / **墨川 · 首席管家**（3/4 侧身真实前后迈腿奔跑帧）；
- **资源管理器实景桌宠**：扫描时自动打开独立资源管理器窗口定位真实命中目录演出；
- **清理阶段 3D 舞者彩蛋**：基于 Three.js 加载开源 `.glb` 骨骼模型（Michelle / RobotExpressive / Xbot，详见 `src/renderer/assets/models/CREDITS.md`），支持多动作串烧、导播运镜、360° 拖拽观赏与导入本地 `.glb`。

---

## 本地开发与打包

环境要求：Windows 10 / 11 x64、Node.js 20+。

```powershell
# 1. 安装依赖
npm install

# 2. 启动桌面应用
npm start

# 3. 运行全量安全与功能自动化测试
npm test

# 4. 打包 Windows 一键安装包（输出至 dist/）
npm run build:exe
```

## 双平台同步（Gitee + GitHub）

```powershell
# 一键依次推送 main 分支与标签至 Gitee 和 GitHub
npm run push:all
```

---

## 许可声明

本项目基于 [MIT License](./LICENSE) 开源；内置 3D 示例模型遵循 `mrdoob/three.js` 各自开源许可，详情见 [src/renderer/assets/models/CREDITS.md](./src/renderer/assets/models/CREDITS.md)。
