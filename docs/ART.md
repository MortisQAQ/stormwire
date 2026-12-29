# 沉井八号的美术与技术

[试玩上浮密电](https://mortisqaq.github.io/stormwire/?pace=109&pack=ballast) · [制作记录和声音参数](../assets/PRODUCTION.md) · [规则与赛制](CHASE.md)

## 电池只够一舱上浮

风暴割断海底电缆。值班员困在八艘潜水舱里，自动发报机已经进水。海面的救援船要收到完整电文才能确定哪条线路仍然可用。每段校验一到，继电器就切掉进度靠后的线路，给剩余舱位保留上浮需要的电量。先发完整份回电的人可以吹排压载水，升到海面。

## 夜班打字机

![夜班外景与标题](descent.jpg)

外景让玩家看见整艘 08 号舱。开始后切到同一位值班员的视角，直到下一局都不移动机位。只留打字机、旧纸、台灯和舷窗。水渍压在纸张左缘，卷角和小破口离开正文。画面下方留出空格键，方便观察字键与击锤的不同动作。

![实际浏览器发报画面](night.jpg)

| 层 | 工作方式 | 修改入口 |
| --- | --- | --- |
| 外景与标题 | 主菜单与按钮独立。竖屏将同一张母图的吊舱和字标上下排布 | [Descent.svelte](../src/client/components/Descent.svelte)、[night.css](../src/client/night.css) |
| 机位 | 1672 × 941 母图。印字区从 (559, 104) 起算，尺寸 550 × 366，底边固定在滚筒上方。舷窗从 (230, 0) 起算，范围 1280 × 393。常见 16:9 桌面画面里的纸张约占屏宽的 42% | [watchFrame](../src/art/optics.ts)、[场景切换](../src/art/view.ts) |
| 卷纸 | SVG 沿折角和受潮的左边缘裁出母图中的纸，放到动态舷窗前方。纸尾与原画在滚筒处叠合，击键和纸面使用同一个缩放比例 | [App.svelte](../src/client/App.svelte) 的 `#stock`、[night.css](../src/client/night.css) |
| 水下 | 远舱放在纸张上方，近舱靠右。舷窗遮罩避开左灯、纸边和窗框。断电和上浮沿用同一套比赛事件 | [泊位](../src/art/line.ts)、[悬缆](../src/art/water.ts) |
| 机械动作 | 键帽从母图取样，按键下沉后回弹。每根字杆绕自己的支点向色带运动，空格只下压长键。减少动态效果时保持静止 | [typewriter.ts](../src/art/typewriter.ts) |
| 纸面 | 上行原稿，下行落墨，横线下方预读三行。每行英文最多 28 格，中文 17 格，标点占半格。红线与下方光标对齐 | [RollingText.svelte](../src/client/components/RollingText.svelte)、[copy.css](../src/client/copy.css) |

更换背景时先校准印字区、舷窗和击键坐标。保持两幅母图的文件名与许可记录一致，编码方式见[素材记录](../assets/PRODUCTION.md)。运行 `npm run test:browser -- night` 验证八种尺寸上的纸边、切换场景时的输入连续性和结算。实测外观建议同时检查低功耗模式、实时 3D 和竖屏。

## 旧式电报机

在设置的「场景」中可选用 0.3 的 Blender 机柜。下文记录这套机柜及两套场景共用的光照、音效和水下动画。

![沉井中的值班台](station.jpg)

开场让玩家看见窗外七艘舱，右边辉光管却显示 08。玩家所在的就是第八艘。把手放到键盘上，纸卷、按键和指针各有任务。起初舷窗里挤满灯光，只剩两人时整个井架暗下去，窗口只有一盏灯陪着你。

| 位置 | 玩家能看到的事 | 事件来源 |
| --- | --- | --- |
| 穿孔纸 | 原稿和输入分两行，下方预读一行。三角指向追逐目标 | `wrapRows`、`raceView` |
| 导轨和圆键 | 键帽下沉再回弹，导轨跟随列位置，换行时右上方铃锤敲响一次 | 本地按键、当前行与列 |
| 左表、右管、下排指示灯 | 打字速度、在线数、剩余信号 | 共用比赛快照 |
| 井内 | 靠近领先者时能看到目标进度，吊舱轻微升降，处于淘汰区的灯变红 | 舱位、相对字距、晋级人数 |
| 断电 | 断路器响起，灯灭，电缆回抽，舱体下沉，气泡卷起泥沙 | 一次性淘汰事件和同一个声像映射 |
| 过关与结局 | 右阀转动，凝水滑落。断讯后改用应急照明。冠军破水看见救援船 | 检查点、胜负与显示时钟 |

## 取景与色彩

- **先保住读字。** 文字位于屏幕中间。固定镜头，无鼠标视差、镜头震动、击键缩放或整张图片扭曲。打字区域只改变墨迹和低幅度的边缘警示。主要动效在行文上下方。竖屏保留纸卷、发报键和窗外舱位，边缘大仪表让位给正文。
- **把材料分开。** 机体是深绿烤漆和旧金属，受力和接触部位有黄铜包边、反光和磨损。镀镍螺丝、胶木键和纸面用不同的粗糙度。纸上的深绿表示自己的动作，铁锈红指向竞争者或危险。配合文字、图形和座次，避免只能靠颜色判断。
- **把光留给状态变化。** 井口向下的冷色光线刻画纵深，舱灯、表盘和辉光管用暖光。终局只有一个对手时降低井架照度。获救后，朝阳照亮右侧机壳。热闹度随剩余人数变化。
- **用声音定位。** 玩家键声在近处，其他舱的敲击更轻并滤去一部分高频。每个被切断的舱位发出一次有方向的断路声，先后相隔 235 毫秒。断电时环境声和配乐短暂降低，按键仍可听见。胜利时可以听见压缩空气、破水和远处船笛。

## 固定镜头里的分层

这是一套浏览器内的分层动画，借鉴 Live2D 的绘制顺序、转轴与延迟运动思路。没有 Cubism SDK、人物追踪或 .moc3 模型。井架和海面是两张独立绘制的远景。下列各层分别受灯、绳索、阀门、气压和输入参数控制。

| 由远及近 | 代码与资产 | 修改要点 |
| --- | --- | --- |
| 井架、井口、海面 | `shaft.webp`、`dawn.webp`、[破水](../src/art/ascent.ts) | 主体留在上部横向观察区。换海面要校准两盏船灯和太阳，检查竖屏裁切 |
| 光柱和悬缆 | [水体](../src/art/water.ts) | 缆绳上端固定，下端连接舱顶。脱钩后只有缆绳回抽 |
| 潜水舱 | [几何](../src/art/bell.ts)、[姿态](../src/art/line.ts) | 水平位置决定声像。被淘汰的席位空出来，其他舱不补位。GPU 使用实例化几何，低功耗路径复用相同的姿态和三种亮灯状态 |
| 水体和玻璃 | [气泡与浮尘](../src/art/brine.ts)、[凝水](../src/art/glass.ts) | 舱外气泡上升，舱内水珠向下流。泄压扰动有次数和寿命限制。手动暂停时锁定显示时钟 |
| 电报机 | [设计参数](../src/art/plan.json)、[Blender 源](../tools/station.py)、[仪表](../src/art/instruments.ts) | 固定机台用离线光线追踪。四档真实键程、回车铃锤和阀轮角度在同一镜头分批渲染，网页只重绘活动零件 |
| 纸面 | [固定取景](../src/art/optics.ts)、[逐行文字](../src/client/components/RollingText.svelte)、[追逐](../src/client/components/Chase.svelte) | 文字使用 DOM。每行尾部空格也占输入位置。主题可替换墨色和纸色，避免改动测量宽度 |

### 改造一个零件

机台入口在 [station.py](../tools/station.py)。以下组成部分共用同一台相机，局部动画和主图需要一起重新渲染。

| 想修改的部分 | 修改位置 |
| --- | --- |
| 车削轮廓、弯管、冲压件 | [form.py](../tools/workshop/form.py) |
| 搪瓷掉漆、黄铜氧化、手掌磨痕 | [finish.py](../tools/workshop/finish.py) |
| 翻边键帽、透明盖、复位弹簧与连杆 | [keyboard.py](../tools/workshop/keyboard.py) |
| 接线板的编织软线与灯塔旧照 | [effects.py](../tools/workshop/effects.py) |
| 空心铜铃和铃锤转轴 | [chime.py](../tools/workshop/chime.py) |
| 玻璃表镜与发光数字的灯丝 | [dial.ts](../src/art/dial.ts) |

静止姿态已经包含在机台图中，运动图集只存非静止帧。调整零件的外轮廓时，也要检查 `plan.json` 中裁切框能否容纳完整行程。纸卷只在第一次跨入下一行时触发铃锤。重排版、纠错或跨回已经打过的行不会多响一次。

### 修改和重建

只改比赛或题库时无需安装 Blender。构建所需图像和声音已随仓库提供。改画面时按影响选择下列命令。

```sh
# Three.js 潜水舱 → 低功耗图集。需要 Chromium 和 WebGL 2。
npm run bake

# 在 Blender 4.5 中重建机台，FFmpeg 打包，再生成潜水舱图集。
npm run bake -- --station

# 或者先单独渲染并保存可编辑的 Blender 文件，再打包同一批分层图。
blender --background --factory-startup --python-exit-code 1 --python tools/station.py -- --out .tmp/plates --shot all --save
npm run bake -- --from .tmp/plates
```

- `BLENDER_EXE` 和 `PW_EXECUTABLE_PATH` 可分别指定 Blender 和 Chromium 路径。`CYCLES_DEVICE` 默认为 CPU，可选 OPTIX、CUDA、HIP 或 METAL。也可在手动渲染时加 `--device OPTIX`。FFmpeg 需要 libwebp。
- 设计图宽 2160、高 1080，坐标 X 向右、Y 向下、Z 向镜头。焦距参数为 1640。零深度平面上 1 毫米投影为 1 个设计像素。默认按 1.5 倍尺寸、26 个样本渲染。真实材质和光照由脚本生成，硬件和渲染器版本可能导致像素级差异。
- `--save` 保存基础机台，活动零件的独立渲染由同一脚本负责。直接修改导出的 .blend 后运行脚本会按代码重新建模。要把修改带进版本库，请改设计图和脚本，连同 WebP 一起提交。
- 修改后先做 `npm run check`、`npm test` 和 `npm run build`，再运行 `npm run test:browser -- station porthole chase gpu`。用 `PW_ARTIFACT_DIR` 留下对照截图。分别检查待机、连续击键、字距小于十、双舱同时断电、两人决赛、胜负、再来一局和竖屏。切换画质以及“降低动态效果”后重复关键动作。

## 参考与取舍

- [Final Sentence 的官方实机片段](https://store.steampowered.com/app/2413950/Final_Sentence/) 把文字输入和身边其他选手的命运放在一个视野里。这里用供电、灯光和缆绳表现同伴消失。场景、设备、题库和声音独立制作。
- [Dino Ignacio 访谈](https://inventinginteractive.com/2013/07/10/interview-dino-ignacio-dead-space/) 讨论了怎样把状态读数放进游戏世界。电报机上的读数同时承担布景和比赛信息。
- [80 Level 的硬表面道具制作拆解](https://80.lv/articles/breakdown-modeling-texturing-realistic-aiming-laser-with-substance-3d) 对材质磨损和参考物的处理启发了机壳、轮廓和表面细节。[Three.js 的材质说明](https://threejs.org/docs/pages/MeshStandardMaterial.html) 用于实时吊舱的金属和粗糙度设置。
- 参考 [Live2D 绘制顺序](https://docs.live2d.com/en/cubism-editor-manual/draworder/) 和[物理参数](https://docs.live2d.com/en/cubism-editor-manual/physics-operation/) 对运动分层，开源制作工具可看 [Inochi Creator](https://github.com/Inochi2D/inochi-creator)。独立检查每层的原位、遮挡、极端位置和回位，再检查合成画面。
- [Game Accessibility Guidelines 关于背景运动的建议](https://gameaccessibilityguidelines.com/avoid-or-provide-option-to-disable-background-movement/) 用于确定关闭背景动态时要保留的状态反馈。玩家仍能读到名次、差距、信号和断讯。
