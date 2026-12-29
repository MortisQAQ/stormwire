# 托管网页和好友房

[公开试玩](https://mortisqaq.github.io/stormwire/) · [GitHub 仓库](https://github.com/MortisQAQ/stormwire) · [房间服务状态](https://stormwire-rooms.yukariyukaro.workers.dev/health)

静态网页包括渲染、音乐、题库工坊和完整的单人比赛。玩家选择创建或加入房间时才会连接 WSS。在线房间用 Cloudflare Workers 和 Durable Objects 执行判定。本机和局域网版由 Node.js 独立运行，二者共享 `src/server/rooms.ts` 和 `src/core`。

## 只发布单人版

先用 Node.js 24 和 npm 11 安装依赖，检查并构建。

```sh
npm ci
npm run check
npm test
npm run build:pages
```

未设置 `STORMWIRE_ROOM_URL` 时，好友房弹窗说明如何下载联机包。将 `.tmp/pages/` 中的 `index.html`、`.nojekyll`、`chase-example.json`、`zh-example.json` 和 `pack-example.json` 发布到静态站点即可。不要发布整个工作目录。离线与局域网安装包使用独立命令 `npm run release`，不会写入云端连接地址。

中文好友房需要 0.5 或更新的房间服务和客户端。先部署房间服务，再发布静态网页。用 `npm run test:browser -- chinese chineseRoom` 检查输入法、同题对战、字差和重赛。

## 配置自己的好友房

1. 在 `wrangler.jsonc` 中设置自己的服务名和 `vars.ALLOWED_ORIGIN`。例如网页是 `https://alice.github.io/game/` 时，来源应为 `https://alice.github.io`，末尾没有斜杠。一个来源下的其他网页也在允许范围内。
2. 确认自己的 [Workers 套餐](https://developers.cloudflare.com/workers/platform/pricing/)和 [Durable Objects 限额](https://developers.cloudflare.com/durable-objects/platform/pricing/)。项目使用 SQLite 类型的 Durable Object，不要求购买数据库或域名。不要将登录信息、账号 ID 或访问令牌放进源码或网页。
3. 登录自己的账号，先试构建。下列命令采用部署时验证过的 Wrangler 版本。执行最后一行会向当前登录的账号发布服务。已有同名服务时先核实目标。

```sh
npx wrangler@4.161.0 login
npx wrangler@4.161.0 deploy --dry-run
npx wrangler@4.161.0 deploy
```

4. 浏览器访问输出域名的 `/health`，预期收到 `Stormwire OK`。以 `wss://` 和 `/wire` 组成服务地址，在构建网页的终端设置环境变量。以下示例需替换为自己的域名。构建器拒绝携带凭据、查询参数、片段或使用明文 WebSocket 的地址。

```powershell
$env:STORMWIRE_ROOM_URL = 'wss://my-game.my-subdomain.workers.dev/wire'
npm run build:pages
```

在 Bash 中运行 `STORMWIRE_ROOM_URL=wss://my-game.my-subdomain.workers.dev/wire npm run build:pages` 即可。

## 发布到 GitHub Pages

为静态文件单独准备 `gh-pages` 工作树。以下命令在仓库根目录用 PowerShell 执行。已有工作树时直接复用。远端已有分支时运行 `git fetch origin gh-pages` 和 `git worktree add --track -b gh-pages .tmp/site-branch origin/gh-pages`，跳过第一行。

```powershell
git worktree add --orphan -b gh-pages .tmp/site-branch
Copy-Item -LiteralPath .tmp/pages/index.html,.tmp/pages/.nojekyll,.tmp/pages/pack-example.json,.tmp/pages/chase-example.json,.tmp/pages/zh-example.json -Destination .tmp/site-branch/
git -C .tmp/site-branch add -- .nojekyll index.html pack-example.json chase-example.json zh-example.json
git -C .tmp/site-branch diff --cached --stat
git -C .tmp/site-branch commit -m "Publish browser game"
git -C .tmp/site-branch push -u origin gh-pages
```

在仓库的 Settings → Pages 选择 Deploy from a branch、`gh-pages`、`/(root)` 并启用 HTTPS。[GitHub Pages 设置说明](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)给出了完整步骤。后续更新只需重新构建、复制这五个文件、提交和推送。更新房间代码时，单独部署 Worker。

## 验证

- 仅测试本机版时运行 `npm run verify`。浏览器测试需要安装 Chromium，或通过 `PW_EXECUTABLE_PATH` 指定可执行文件。
- 测试自己部署的网页时，在独立终端显式提供两个 URL。页面 URL 保留末尾斜杠。测试会实际创建临时房间和测试呼号，并在结束后断开。请仅针对自己管理的服务运行。

```powershell
$env:STORMWIRE_TEST_URL = 'https://alice.github.io/game/'
$env:STORMWIRE_TEST_WIRE = 'wss://my-game.my-subdomain.workers.dev/wire'
npm run test:rooms
npm run test:browser -- night chase paceLink offline workshop friends
```

`offline` 是单人流程测试的名字。设置页面 URL 后，这组测试会直接打开线上游戏。也可通过 `npx wrangler@4.161.0 dev --local` 在本地模拟 Worker，将测试服务地址改为其输出的 `ws://127.0.0.1:端口/wire`，保留配置允许的网页来源，单独运行 `npm run test:rooms`。

## 运行边界

- 房间码用于邀请，知道码的人可在开赛前加入。来源检查只约束浏览器，无法代替登录、身份认证和防作弊。服务器按收到按键的时间判定，网络延迟会影响名次。
- 所有房间共享一个内存实例，最多同时接入 96 条连接，每间最多 8 人。未入房的连接在 30 秒后、空闲大厅和结算界面在 10 分钟后由定时检查回收。活动比赛结束前保留观众。最后一人离开即回收房间。
- 建连后的第一条入房消息上限为 48 KiB，入房后单条消息上限为 512 字节。按连接限速，突发额度 90，每秒恢复 28。普通消息消耗 1，中文上屏按汉字数消耗，每次最多 32 字。
- 服务只使用内存保存玩家呼号、题库与对局状态。游戏没有用户账号、永久战绩或断线恢复机制。宿主平台可能处理请求元数据。重启、更新或达到平台额度上限都可能中断对局，单人模式仍可玩。
- 如需临时关闭在线入口，清除 `STORMWIRE_ROOM_URL` 后重新构建并发布网页。需要停止接受旧页面的连接时，再单独关闭对应 Worker 的公网路由。
