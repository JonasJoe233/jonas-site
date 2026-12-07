# Jonas

Jonas Qiao 的个人网站。收录阅读、探索与个人项目。

网站基于 Astro，以 Cactus 的安静排版为起点。
主页、文章与项目使用共享样式。
每日任务只生成 Markdown，不生成页面或 CSS。

## 本地运行

需要 Node.js 22.23.4 或更高版本、npm 和 Python 3。

```sh
npm ci
npm run dev
```

```sh
npm run test
npm run check
npm run build
npm run check:links
npm run preview
```

## 内容

- 文章：`src/content/post/YYYY-MM-DD-slug.md`。
- 项目：`src/content/project/slug.md`。
- 简介与地址：`src/site.ts`。
- 排版与颜色：`src/styles/global.css`。
- 共享页面：`src/layouts/Base.astro`。

文章元数据包含标题、摘要、日期、作者、标签和来源。
BLOG 分为「我的文章」「AI 探索」「每日新知」。
`series` 标记分类，`author` 标记实际作者。
每日新知署名 `codexCLI`。
同日去重只针对每日新知，不限制其他栏目。
`projects` 字段可把文章关联到个人项目。

构建前检查日期、来源、长度及重复文章。
正文拒绝 HTML、脚本、嵌入资源与凭证样式文本。
搜索由 Pagefind 生成。文章通过 RSS 订阅。

每日任务失败时，本机会弹出错误提示。
提示显示失败阶段与具体原因，最多等待两分钟。
执行超时和启动失败也会触发提醒。
错误与提醒结果保存在 `.local/failure-alert-日期.json`。

发布前用 `npm run check:links` 检查构建结果。
检查站内路由、锚点及 GitHub 仓库的匿名可读性。
仓库改名后使用当前地址，私有来源不作为公开阅读入口。
外部论文和机构页面还需核对标题及内容。

## Cloudflare

主要阅读地址：<https://jonas-openfield.pages.dev/>。
同步地址：<https://jonas.openfield.workers.dev/>。
静态文件同时托管在 Pages 和 Workers Static Assets。
Pages 项目为 `jonas-openfield`，生产分支为 `main`。
Workers 配置位于 `wrangler.jsonc`。
`scripts/deploy.mjs` 先发布 Pages，再同步 Workers。
同一份构建结果用于两个入口。
部署前把 `src/site.ts` 的地址设为实际域名。

```sh
npx wrangler login
npm run build
npm run deploy
```

认证由本机 Wrangler 管理。
仓库不保存 API token 或用户登录状态。
以后绑定独立域名时，同步更新站点地址。

## 每日任务

```sh
npm run daily -- --check
npm run daily
```

`CODEX_BIN` 可指定兼容 Codex CLI 的本机执行器。
默认命令为 `codex`。需要已登录的 GitHub 和 Wrangler。

执行器按北京时间确定日期。
生成结果先经过内容检查和构建，再提交到 GitHub。
随后同步发布两个入口，并检查文章、主页与分类。
任一入口核查失败，发布状态都会保留失败原因。
生成与部署分别记录，失败后可重新运行。
同一天不会再生成第二篇。

`.local/` 保存运行记录，不进入公开仓库。
macOS 的定时运行需要电脑开机、登录及联网。
本仓库提供执行器，系统调度由站点所有者配置。

## 音乐

音乐模块来自 [endless-loop-music](https://github.com/JonasJoe233/endless-loop-music)。
首页先显示全屏开始入口，明确标注开启配乐。
点击后展示主页并开始音乐，进入后保留声音开关。
16 小节乐句共约 53 秒，音高与速度保持固定。
低音、旋律和轻拍按实际播放时间渐进加入。
大字标与流动背景只放在进入首屏。
进入后直接展示简介、BLOG 和个人项目。
首页鼠标移动采用参考站点的 ±200 cents 与中央死区。
鼠标位置持续控制音高与纸纹形变。
连续底纹覆盖正文与边缘，文字附近降低对比。
手机触摸与滚动推动底纹，不强制改变音高。
向下阅读只轻微收敛节奏音量。
静音期间不推进编排，继续播放沿用原进度。
站内导航保留声音实例，切到后台标签页继续播放。
主动暂停或离开网站时，音乐停止。
合成分轨采用统一电平校准，保留相对音量与峰值余量。
离开首页后停止背景动画，阅读页保留静音控制。
减少动态效果时，首页只画静态背景。
本站没有使用小丑牌的游戏原声或第三方录音。

## 开源归属

视觉基础参考 [Astro Cactus](https://github.com/chrismwilliams/astro-theme-cactus)。
参考版本：`a6f7485cf89de38cea647a1809691fd23c4dfb5c`。
保留其 MIT 许可于 `LICENSE-Cactus`。
本站实现精简的页面与内容管线。

音乐源版本：`8d7b63cccf56ddc1cf26ffb8b97ab2e865ff4776`。
音乐模块许可位于 `public/music/LICENSE`。
本站代码使用 MIT，见 `LICENSE`。
文章内容版权归站点所有者，代码许可不涵盖正文。

Jonas 确定方向，由 Codex CLI 协助编写与验证。
