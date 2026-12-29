<script lang="ts">
  import { tick, onMount } from 'svelte'
  import { mods } from '../catalog.ts'
  import { icon } from '../icons.ts'
  import { difficulties, levels, minPace, maxPace, type Difficulty } from '../../core/bots.ts'
  import { recovery } from '../../core/chase.ts'
  import { paceUnit } from '../../core/language.ts'
  import type { Pack } from '../../core/pack.ts'
  import { rulesFor, ruleSummary } from '../../core/rules.ts'
  import { dialogs, invitedCode, type Actions, type Panel } from '../ui.ts'
  import type { Settings, Library } from '../library.ts'
  import Workshop from './Workshop.svelte'
  import Friends from './Friends.svelte'
  let {
    panel,
    notice,
    online,
    invite,
    settings,
    actions,
    pack,
    lib,
    connecting,
    renderer,
  }: {
    panel: Panel
    notice: string
    online: boolean
    invite: string
    settings: Settings
    actions: Actions
    pack: Pack
    lib: Library
    connecting: boolean
    renderer: string
  } = $props()
  let dialog: HTMLDialogElement
  const sliders = [
    ['volume', '总音量'],
    ['music', '配乐'],
    ['weather', '舱内环境声'],
  ] as const
  const details = [
    '建议 15–25 WPM，适合熟悉键位和规则。',
    '建议 25–45 WPM，保持节奏，留意信号。',
    '建议 45–75 WPM，适合熟练的盲打选手。',
    '建议 95–110 WPM，缩短停顿，保持准确。',
    '建议 110–125 WPM，试着守住领先。',
    '建议 125 WPM 以上，挑战高速冲刺。',
  ]
  const rules = $derived(rulesFor(pack.rules))
  const zh = $derived(pack.lang === 'zh')
  const unit = $derived(paceUnit(pack.lang))
  const instruction = $derived(
    zh
      ? '切换到中文输入法，按原文选词上屏，标点免打。选错词时保留打对的部分，从第一个错字补打。'
      : '输入英文字母和空格，不分大小写。',
  )
  const selectedSkill = $derived(
    rules.format === 'chase' ? levels.findIndex((v) => v === settings.pace) : settings.skill,
  )
  const correctionText = {
    retry: '按光标补打正确字符',
    word: '从当前单词开头重打',
    line: '从整句开头重打',
  }
  onMount(() => {
    dialog.showModal()
    const modal = dialog
    return () => modal.close()
  })
  async function focusPanel(which: Panel) {
    await tick()
    if (!dialog?.open || which !== panel) return
    dialog.scrollTop = 0
    const selector =
      which === 'friends' && invitedCode()
        ? '#code'
        : which === 'remove'
          ? '[data-go=packs]'
          : which === 'packs'
            ? '.pack.selected .use'
            : 'button.selected,input[type=text],button.primary'
    const field = dialog.querySelector<HTMLElement>(selector)
    field?.focus({ preventScroll: true })
    if (which === 'packs') field?.closest('.pack')?.scrollIntoView({ block: 'nearest' })
    if (field instanceof HTMLInputElement) field.select()
  }
  $effect(() => {
    void focusPanel(panel)
  })
  $effect(() => {
    if (notice)
      void tick().then(() => dialog?.querySelector('#notice')?.scrollIntoView({ block: 'nearest' }))
  })
  function close() {
    actions.go('close')
  }
  function backdrop(event: MouseEvent) {
    if (event.target !== dialog) return
    const { left, right, top, bottom } = dialog.getBoundingClientRect()
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom)
      close()
  }
</script>

<dialog
  id="modal"
  bind:this={dialog}
  aria-labelledby="dialog-title"
  oncancel={(e) => {
    e.preventDefault()
    close()
  }}
  onpointerdown={backdrop}
>
  <div class="modalTop">
    <h2 id="dialog-title">{@html icon(dialogs[panel][1])}{dialogs[panel][0]}</h2>
    <button class="tool" aria-label="关闭" title="关闭" data-go="close" onclick={close}>
      {@html icon('close')}
    </button>
  </div>
  <div class="modalBody">
    {#if panel === 'settings'}
      {#each sliders as [id, name]}
        <label class="setting">
          {name}
          <input
            type="range"
            min="0"
            max="100"
            value={settings[id]}
            {id}
            oninput={(e) =>
              actions.apply({
                [id]: e.currentTarget.valueAsNumber,
                ...(id === 'volume' && e.currentTarget.valueAsNumber > 0 ? { muted: false } : {}),
              })}
          />
          <output id={id + '-value'}>{settings[id]}</output>
        </label>
      {/each}
      <label class="setting">
        降低动态效果<input
          type="checkbox"
          id="reduced"
          checked={settings.reduced}
          onchange={(e) => actions.apply({ reduced: e.currentTarget.checked })}
        />
      </label>
      <label class="setting">
        场景
        <select
          id="scene"
          value={settings.night ? 'night' : 'station'}
          onchange={(e) => actions.apply({ night: e.currentTarget.value === 'night' })}
        >
          <option value="night">夜班打字机</option>
          <option value="station">旧式电报机</option>
        </select>
      </label>
      <label class="setting">
        画面质量
        <select
          id="quality"
          value={String(settings.quality)}
          onchange={(e) => actions.apply({ quality: Number(e.currentTarget.value) })}
        >
          <option value="1">自适应</option><option value="0.65">低功耗</option><option value="2">
            实时 3D
          </option>
        </select>
      </label>
      <p class="sub">
        舱外画面 · {renderer === 'three' ? '实时 3D' : '低功耗预渲染'}{settings.muted
          ? '　声音已关闭'
          : ''}
      </p>
      {#if mods.length}
        <div class="divider"></div>
        <h3>本地扩展</h3>
        <div class="mod-switch">
          {#each mods as mod (mod.id)}
            <label class="check">
              <input
                type="checkbox"
                id={'mod-' + mod.id}
                checked={settings.mods[mod.id]}
                onchange={(e) =>
                  actions.apply({ mods: { ...settings.mods, [mod.id]: e.currentTarget.checked } })}
              />{mod.name}
            </label>
          {/each}
        </div>
      {/if}
      {#if online}<p class="sub">房间比赛仍在进行，打开设置不会暂停。</p>{/if}
      <button class="btn primary stretch" data-go="close" onclick={close}>完成</button>
    {:else if panel === 'pause' || panel === 'leave'}
      <p>
        {online
          ? '联机比赛仍在进行。离开房间后，你将退出本场比赛。'
          : '电文进度已保留，电脑对手已暂停。'}
      </p>
      <div class="bar">
        <button class="btn primary" data-go="close" onclick={close}>{@html icon('play')}继续比赛</button>
        <button class="btn" data-go="exit" onclick={() => actions.go('exit')}>
          {online ? '离开房间' : '返回首页'}
        </button>
      </div>
    {:else if panel === 'skill'}
      {#if rules.format === 'chase'}
        <div class="pace-setting">
          <label for="pace-range">自定配速 · <strong>{settings.pace} {unit}</strong></label>
          <input
            id="pace-range"
            type="range"
            min={minPace}
            max={maxPace}
            step="1"
            value={settings.pace}
            oninput={(e) => actions.apply({ pace: e.currentTarget.valueAsNumber })}
          />
          <button class="btn primary" data-go="accept-pace" onclick={close}>确定</button>
        </div>
      {/if}
      {#each difficulties as d, i}
        <button
          class={['choice', { selected: selectedSkill === i }]}
          data-go="difficulty"
          data-id={i}
          onclick={() => actions.skill(i as Difficulty)}
        >
          <div>
            {d}{#if rules.format === 'chase'}
              · {levels[i]} {unit}{/if}
            <p>{details[i].replace('WPM', unit)}</p>
          </div>
          {@html icon(selectedSkill === i ? 'tick' : 'next')}
        </button>
      {/each}
      <p class="sub">
        只影响电脑对手。{rules.format === 'chase'
          ? '数字为最快组的参考配速，实际速度有起伏。'
          : '所有潜水舱抄发同一段电文。'}
      </p>
    {:else if panel === 'help'}
      <p><strong>{pack.title}</strong> · {ruleSummary(rules, pack.lang)}</p>
      {#if rules.format === 'chase'}
        <h3>01　上浮规程</h3>
        <p>
          风暴割断了海底电缆。八舱共用一组应急电池，只有第一份完整回电能启动上浮泵。自动发报机进水了，照着纸上的遇险电文逐字重发。
        </p>
        <p>
          上行是原稿，下行是你的输入。{instruction}趣味电文里的错字也要照打。单人赛有 7 个 AI
          对手，好友房支持 2–8 人。
        </p>
        <h3>02　领先者触发关闸</h3>
        <p>
          每到一根红色标杆，落后的舱被切断电源，8 → 6 → 4 → 2 → 1。<strong>
            不要停，领先距离会保留。
          </strong>同进度先比总失误，再比谁更早到达。最后两舱抢先打完获胜。
        </p>
        <p>
          {#if settings.night}
            红色菱形是你，小三角标记对手的光标。落到淘汰区时，三角改为标记最后一名安全选手。{zh
              ? ''
              : '凹形标记表示空格。'}点纸面左上角的名次可看各舱差距。
          {:else}
            绿色菱形是你，红色三角标记对手的光标。落到淘汰区时，三角改为标记最后一名安全选手。底部 +5
            代表对方比你快 5 字。
          {/if}
        </p>
        <h3>03　错键与过载</h3>
        <p>
          每次失误扣一格信号，连对 {recovery(pack.lang)} 字恢复一格。耗尽 {rules.maxErrors} 格时{rules.onError ===
          'word'
            ? zh
              ? '最多回退 2 字'
              : '退到词首，最多回退 6 字'
            : rules.onError === 'line'
              ? zh
                ? '最多回退 4 字'
                : '最多回退 12 字'
              : '只需补打'}，随后信号充满。错键不会直接淘汰你。
        </p>
      {:else}
        <h3>01　抢先打完同一条电文</h3>
        <p>
          单人局有你和 7 名 AI 对手。{rules.format === 'knockout'
            ? '每轮晋级人数减半，8 → 4 → 2 → 1，单数向上取整。'
            : '每轮淘汰末位，直到只剩一人。'}好友房支持 2–8 人。
        </p>
        <h3>02　跟着光标输入</h3>
        <p>
          上行是原稿，下行是你的输入。{instruction}错键扣一格信号，<strong>
            {zh && rules.onError === 'word' ? '回退至多两个字' : correctionText[rules.onError]}
          </strong>，不用退格。每轮错 {rules.maxErrors} 次出局，晋级后信号恢复。
        </p>
        <h3>03　争取上浮</h3>
        <p>
          进度条上的小刻度标出你要超过的对手。名额满即结算。超时依次比较进度、失误数和到达时间，零进度淘汰。决胜轮率先完成，或成为仅剩的舱位，即获胜。
        </p>
      {/if}
      <p class="sub">
        {zh
          ? '速度按每分钟打对的汉字数计算。拼音和选词不计分。'
          : 'WPM 按每 5 个正确字符为一词计算。'}单人局按 Esc 暂停，联机时比赛持续进行。
      </p>
      <button class="btn primary stretch" data-go="close" onclick={close}>明白了</button>
    {:else if panel === 'packs' || panel === 'editor' || panel === 'remove'}
      <Workshop {lib} {pack} {panel} {actions} />
    {:else if panel === 'friends'}
      <Friends {pack} {settings} {actions} {connecting} />
    {:else if panel === 'invite'}
      <p>复制邀请链接，在同一服务器打开。</p>
      <input type="text" readonly id="invite-link" value={invite} aria-label="邀请链接" />
    {/if}
    <div id="notice" class="hiddenMsg" role="status">{notice}</div>
  </div>
</dialog>
