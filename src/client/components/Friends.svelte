<script lang="ts">
  import { untrack } from 'svelte'
  import { icon } from '../icons.ts'
  import { invitedCode, publicRooms, type Actions } from '../ui.ts'
  import type { Settings } from '../library.ts'
  import { basePort } from '../../core/protocol.ts'
  import { difficulties } from '../../core/match.ts'
  import type { Pack } from '../../core/pack.ts'
  import { ruleSummary, rulesFor } from '../../core/rules.ts'
  import { paceUnit, languageName } from '../../core/language.ts'
  let {
    pack,
    settings,
    actions,
    connecting,
  }: { pack: Pack; settings: Settings; actions: Actions; connecting: boolean } = $props()
  let call = $state(untrack(() => settings.call))
  let code = $state(invitedCode())
  let fill = $state(false)
  function connect(join: boolean) {
    const name = call.trim()
    const room = code.trim().toUpperCase()
    if (!/^[a-zA-Z0-9_-]{1,12}$/.test(name)) {
      actions.notice('呼号请用 1–12 个英文字母、数字、短横线或下划线')
      return
    }
    if (join && !/^[A-Z0-9]{5}$/.test(room)) {
      actions.notice('请输入 5 位房间码')
      return
    }
    actions.connect(
      join
        ? { t: 'join', name, code: room }
        : { t: 'create', name, pack, fill, skill: settings.skill, pace: settings.pace },
    )
  }
</script>

{#if location.protocol === 'file:'}
  <p>你正在使用离线版。好友房需要房间服务器，单人开局随时可用。</p>
  <p>
    在电脑上运行联机包中的 <strong>
      启动联机.cmd
    </strong>，再打开本机房间首页。与其他电脑联机时，需要在可信局域网运行局域网版，并使用房主的局域网地址。
  </p>
  <a
    class="btn primary stretch"
    target="_blank"
    rel="noopener"
    href={'http://127.0.0.1:' + basePort + '/'}
  >
    打开本机房间首页
  </a>
{:else if publicRooms === ''}
  <p>这个网页版本提供单人赛和题库工坊。下载玩家包后，可以在同一台电脑或可信局域网中开好友房。</p>
  <a
    class="btn primary stretch"
    href="https://github.com/MortisQAQ/stormwire/releases/latest"
    target="_blank"
    rel="noopener noreferrer"
  >
    下载玩家包
  </a>
{:else}
  <div class="connection">
    <div class="name-field">
      <label for="call">你的英文呼号</label>
      <input
        id="call"
        type="text"
        bind:value={call}
        maxlength="12"
        autocomplete="off"
        spellcheck="false"
      />
    </div>
    <form
      onsubmit={(e) => {
        e.preventDefault()
        connect(true)
      }}
    >
      <label for="code">已有房间码</label>
      <div class="pair">
        <input
          id="code"
          type="text"
          maxlength="5"
          autocomplete="off"
          placeholder="5 位房间码"
          bind:value={code}
        />
        <button class={['btn', { primary: !!invitedCode() }]} data-go="join" disabled={connecting}>
          加入房间
        </button>
      </div>
    </form>
    <div class="divider"></div>
    <h3>新建房间 · 2–8 人</h3>
    <p class="sub">
      {languageName[pack.lang]} · {pack.title} · {ruleSummary(rulesFor(pack.rules), pack.lang)}
    </p>
    <label class="check">
      <input type="checkbox" id="fill" bind:checked={fill} />用电脑补足 8 台（{pack.rules?.format ===
      'chase'
        ? settings.pace + ' ' + paceUnit(pack.lang)
        : difficulties[settings.skill]}）
    </label>
    <button
      data-go="create"
      class={['btn', 'stretch', { primary: !invitedCode() }]}
      disabled={connecting}
      onclick={() => connect(false)}
    >
      {@html icon('group')}创建好友房
    </button>
    {#if publicRooms}<p class="sub">服务器会接收呼号、房主题库和比赛按键。请勿使用私人信息。</p>{/if}
    {#if connecting}<p class="sub" role="status">正在连接房间…</p>{/if}
  </div>
{/if}
