# Stormwire 维护入口

先读 README 和 docs/ARCHITECTURE.md，再按需求只打开相关目录。这里的项目边界是当前目录。请勿扫描或更改相邻项目。

- 中英文输入判定与比赛时间只改 src/core。核心代码保持可在 Node.js 里用种子和传入的时间直接测试。不要从 UI、服务器或 MOD 复制一份结算公式。
- 添加内容优先用 src/packs 下的 JSON。前端局内扩展见 src/mods/api.ts。网络载入的包一律只解析数据，浏览器与服务器使用同一解析器。
- 修改 Svelte 界面时保留键盘导航、单人暂停、好友房权威时钟和竖屏布局。只允许静态自有图标进入原始 HTML 插槽。
- 模型和烘焙图要保持一致。修改 Three.js 潜水舱后运行 npm run bake，修改 Blender 机柜后运行 npm run bake -- --station，详见 docs/ART.md。记录新增素材的来源与允许分发的许可。
- 规则修改同步更新 tests、schema 和 docs。先运行 npm run check 与 npm test，再按影响范围跑发布构建、房间或浏览器回归。提到实测时写明环境与局限。
- 不要手改 build、releases、node_modules。用户数据只在浏览器本地保存，不在仓库放账户信息、密钥、绝对机器路径或个人比赛记录。
