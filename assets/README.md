# 素材清单

本项目随源码和玩家包分发的项目自制素材采用与主体相同的 MIT 许可。第三方依赖和字体保留各自的许可，详见根目录的第三方声明。导入的用户题库由各自作者决定如何分享。

| 文件 | 来源与用途 |
| --- | --- |
| `descent-source.png` 与 `descent.webp` | GPT Image 为本项目绘制的沉井外景和标题。竖屏用同一张图的舱体和标题区域分别排版 |
| `watch-source.png` 与 `watch.webp` | GPT Image 为本项目绘制的夜班打字机与舷窗空景。键帽行程、击锤、电文和悬吊舱由游戏驱动 |
| Special Elite Latin 400 | 通过 `@fontsource/special-elite` 打包的打字机字形，采用 Apache-2.0 许可，随发行版嵌入声明 |
| `shaft-source.png` 与 `shaft.webp` | ImageGen 创作的水下沉井母图和游戏用压缩版本。环境中的灯、泡沫和吊舱分层绘制 |
| `dawn-source.png` 与 `dawn.webp` | ImageGen 创作的海面救援船母图和游戏用压缩版本。窗内水线、飞溅和船灯由代码补充 |
| `keepsake.png` | ImageGen 绘制的黑白灯塔旧照。用于 Blender 内弯曲的相纸，游戏只加载包含它的机台渲染图 |
| `station.webp` | 用 [Blender 场景脚本](../tools/station.py) 建模和渲染的固定机台 |
| `plungers.webp`、`chime.webp`、`valve.webp`、`guide.webp` | 同一模型独立渲染的按键行程、铃锤、阀门和游标 |
| `bells.webp` | 由 [Three.js 吊舱模型](../src/art/bell.ts) 生成的低功耗图集，七个机位各有三种通电状态 |
| `bell.mp3` | Sound 为本项目创作的深海舱内声场。约 22.5 秒的交叉淡化循环 |
| `mechanism.mp3` | Sound 制作的行末铃与回车、压缩空气阀门。前 0.9 秒为回车，后 1.6 秒为泄压 |
| `rescue.mp3` | Sound 制作的破水和远处船笛，约 6 秒，重开即停 |
| `squall-source.png` | 为本项目用图像生成工具创作的海岸风暴与灯塔远景母图 |
| `squall.webp` | 0.1 版压缩远景，保留供主题作者参考 |
| `blackwater-source.png` | ImageGen 为本项目生成的暴风、船只和信号弹远景母图 |
| `blackwater.webp` | 0.2 版使用的 3:1 压缩远景，光束、天气和信号弹辉光独立绘制 |
| `breaker.wav` | Sound 为本项目制作的信号枪和断路器音效，经混合、剪辑和电平处理 |
| `switches.wav` | Sound 生成的机械开关音效，每段 0.6 秒，共三段 |
| `surge.mp3` | Sound 为比赛制作的原创器乐配乐，循环约 47.5 秒 |
| `receiver.webp` | 旧版 Three.js 收发机的静帧，保留给主题作者。旧模型源码见 v0.2.1 标签 |
| `weather.mp3` | Sound 生成的 21 秒风雨环境声循环，旧版使用 |
| `nightwatch.mp3` | Sound 为本项目生成的原创氛围配乐，约 63 秒。处理了循环交接 |
| `keybed.wav` | Sound 生成的机械键盘音效，切成 7 段，每段 0.22 秒，48 kHz 单声道。前六段是字母键，最后一段是空格键 |

新增图像、音效和配乐的工具、提示词和后期处理见[制作记录](PRODUCTION.md)。

当前游戏不会打包旧的海岸风暴、收发机和风雨素材。制作流程见[场景美术](../docs/ART.md)。其他短促的电台提示音由 Web Audio 合成。两套拉丁字体来自 Fontsource，中文字体使用玩家操作系统中的字体。生成工具不参与游戏运行。

替换键盘音频时保持片段长度和顺序，或者同步调整 `src/client/sound.ts` 的采样偏移和时长。更新远景后检查 `src/art/water.ts`、`src/art/ascent.ts` 中的光线锚点以及手机取景。不要将私有生成任务标识、临时下载链接或外部游戏素材写入这些文件。
