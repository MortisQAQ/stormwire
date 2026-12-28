# 自制 MOD

## 三个入口

| 想做的事 | 入口 | 需要构建吗 |
| --- | --- | --- |
| 换题库、淘汰方式、错键惩罚和信号上限 | 游戏内“题库工坊”或 JSON 文件 | 不需要 |
| 让新题库随项目内置 | 在 `src/packs/` 加一个 JSON 文件 | 需要，Vite 自动发现 |
| 加入局内反馈或主题 | 在 `src/mods/` 加一个 `*.mod.ts` | 需要，Vite 自动发现 |
| 实现全新赛制或打字机制 | 修改 `src/core/rules.ts` 中的注册表和共享测试 | 客户端和服务器同时重建 |

## 一篇电文打到底

导入 [近岸冲刺](../examples/riptide.json) 就能试一局短距离的连续赛。设置 `rules.format` 为 `chase`，每行放一篇完整电文。工坊会在每局开头随机选一篇，按参赛人数计算关闸位置。房主选择配速，题库不能执行脚本或读取对手状态。

在这个赛制里，`maxErrors` 表示信号容量。每次连对 20 字恢复一格，耗尽才执行一次 `onError`，随后信号充满。`retry` 留在原位，`word` 回到词首且最多退 6 字，`line` 最多退 12 字。过载不会撤销已经结算的关闸。短局按下面的传统规则处理。

## 分享一套内置题库

在试玩地址后加 `?pack=ballast&pace=105` 即可预选「上浮密电」和 105 WPM。四套长文的 ID 是 `sounding`、`ballast`、`distress` 和 `midwatch`。可以单独传 `pack`，值是构建时内置的题库 ID。只传有效配速会打开默认长波追逐。房间邀请优先。链接不能下载外部文件、指定本地私有题库或改变联机地址。发布自有版本加入新内置题库时，如果 ID 和玩家之前的本地创作重名且内容不同，原作会以可用的 `-local-N` 后缀保留，供玩家继续编辑和导出。

## 第一个短局内容包

将以下内容存成 UTF-8 的 `harbor.json`，打开工坊，点“导入 JSON”。也可以直接复制内置包，在编辑器里改完后点“保存并选用”。复制会产生新 ID。

```json
{
  "version": 1,
  "id": "harbor",
  "title": "归港",
  "lang": "en",
  "rules": {
    "format": "knockout",
    "maxErrors": 3,
    "onError": "word"
  },
  "lines": [
    "listen to the sea",
    "the last ship is almost home",
    "keep the lantern burning until the boat returns"
  ]
}
```

试着输入 `listen t`，再输入错误的字母。橙色光标会退回到 `to` 的开头。想换成整句回卷和末位淘汰，可以导入 [冷锋挑战](../examples/cold-front.json)。

- 每个文件最大 32 KiB，每个浏览器来源最多保存 24 个自定义包。打开隐私模式或关闭本地存储时可以临时使用。需要保留的题库请另行导出。
- `id` 是唯一标识，长度 2–40，以小写字母开头，只能包含小写字母、数字和短横线。相同内容和 ID 会重新选中，内容冲突会提示更换 ID。
- `title` 最长 24 个字符，支持文字、数字、单个半角空格、点、短横线和下划线。界面标题可用中文。输入语言固定为 `en`。
- `lines` 在追逐赛含 1–240 篇，每篇 96–1200 个字符。短局含 3–240 句，每句 12–76 个字符。每条必须有至少两个词，每个词不超过 16 个字母。只用 A–Z 和单空格，不要首尾空格或连续空格。忽略大小写后不许重复。短局按长度由短到长分段抽题，同一局不重复。
- `rules` 可省略或只填部分字段。未知字段会被拒绝。浏览器和房间程序都会重新校验。房主选择的电文直接由服务器按轮发给其他玩家，朋友无需先安装同一题库。

| 字段 | 默认值 | 可选值与含义 |
| --- | --- | --- |
| `format` | `knockout` | `chase` 连续赛。`knockout` 每轮保留一半，单数向上取整。`attrition` 每轮淘汰末位，需要至少 7 句 |
| `maxErrors` | `3` | 1–5 的整数。短局本轮第 N 次打错即出局，追逐赛耗尽时过载 |
| `onError` | `retry` | `retry` 原位补打，`word` 重打当前词，`line` 重打这一句 |

JSON Schema 位于 [schema/pack.v1.schema.json](../schema/pack.v1.schema.json)。用编辑器的文件关联功能指定 Schema。导入器会另外检查编码字节数、大小写折叠后的重复句子等约束，最终以共享解析器为准。不要往内容包里放脚本、URL、HTML 或 `$schema` 字段。

## 编写本地扩展

代码扩展和客户端一起编译，拥有页面脚本的能力。只把审阅过的代码放进源码树。工坊不会执行扩展代码，其他房间成员也不会收到你的本地扩展。

在 `src/mods/` 新建 `spaces.mod.ts`，保存后运行 `npm run dev` 或重新构建。进入“设置 → 本地扩展”即可开启。

```ts
import type { ClientMod } from './api.ts'

export default {
  id: 'spaces',
  name: '本轮空格计数',
  enabledByDefault: false,
  activate({ hint }) {
    let count = 0
    return {
      onEvent(event) {
        if (event.type === 'count' || event.type === 'reset') {
          count = 0
          hint('')
        } else if (event.type === 'key' && event.key === ' ' && !event.wrong) {
          hint('已发空格 × ' + ++count)
        }
      },
    }
  },
} satisfies ClientMod
```

开发者可以从 [连击计数](../src/mods/streak.mod.ts) 和 [琥珀主题](../src/mods/amber.mod.ts) 开始。每个扩展 ID 唯一。`activate` 每次启用时执行，`dispose` 在关闭时撤掉自行注册的监听器、类名和资源。短提示只用纯文本，错键、空格、晋级线等内置提示优先。出错的扩展会在当前会话停用，可关闭并重新开启。

| 事件 | 何时触发 |
| --- | --- |
| `start`、`reset`、`joined` | 开局、回首页、进入或返回房间 |
| `count` | 倒计时发生变化，`remaining === 0` 才是正式开打 |
| `key` | 有效局内按键，含 `key` 和 `wrong`。联机时是本地回显，不能据此认定名次 |
| `danger`、`eliminated` | 进入危险状态，或某一席位出局。后者含 `id`、`name`、`self`、`pan`、`delay`，延时单位为秒 |
| `rival`、`lead` | 限频的附近对手敲击，或确认领先易主。分别含方向和距离，或 `ahead` |
| `checkpoint` | 连续赛进入新阶段，含 `stage` 和 `left`。不会重置局内扩展 |
| `overload` | 当前玩家过载，`rewind` 为相邻快照上可见的回退字符数 |
| `pass`、`win`、`lose` | 晋级、夺冠、出局 |

## 改造舱内外的画面

保留英文排版、暂停和输入捕获时，可以像 [琥珀主题](../src/mods/amber.css) 一样，仅给纸卷覆盖颜色变量。换成新背景、重画机械结构或制作新的舱外场景，请读[场景制作](ART.md)。背景资源随构建分发。运行时导入的题库里没有样式、脚本或远程图片入口。

## 添加规则

1. 将新赛制作为命名条目加入 `formats`，提供 `name` 与 `cutoff(n)`。任意 2–8 人时，晋级位数必须是 1 到 n−1 之间的整数。若添加错键处理，在 `corrections` 添加 `name` 和纯函数 `index(text, i)`。新光标应在 0 到 i 之间。
2. 更新 Schema 的枚举和最少题量要求、玩法说明、适用的示例和测试。编辑器会读取规则表，题量根据 8 人局最多轮数计算。
3. 特别测试单数房间、连错、超时、退出和在晋级边界输入的情况。若新机制不满足现有轮次模型，另加协议版本，避免悄悄改变旧包的含义。
4. 运行 `npm run verify`，确认本地和房间结算一致，再分发一起构建的客户端、房间程序和示例。
