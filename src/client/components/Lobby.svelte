<script lang="ts">
  import { levels, difficulties } from '../../core/bots.ts'
  import { icon } from '../icons.ts'
  import type { Lobby } from '../../core/protocol.ts'
  import { ruleSummary } from '../../core/rules.ts'
  import { paceUnit } from '../../core/language.ts'
  import type { Actions } from '../ui.ts'
  let { room, self, go }: { room: Lobby; self: string; go: Actions['go'] } = $props()
  const seats = $derived([...room.people, ...Array<undefined>(8 - room.people.length).fill(undefined)])
  const host = $derived(room.host === self)
  const waiting = $derived(room.people.length < 2 && !room.fill)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
</script>

<div class="lobby">
  <div class="lobbyhead">
    <h2>房间码 <span class="code">{room.code}</span></h2>
    <button class="btn" data-go="invite" onclick={() => go('invite')}>
      {@html icon('copy')}{local ? '复制本机邀请链接' : '复制邀请链接'}
    </button>
  </div>
  <div class="lobbyInfo">
    <span>{room.people.length} / 8 名真人</span>·<strong title={room.title}>
      {room.lang === 'zh' ? '中文 · ' : ''}{room.title}
    </strong>·<span title={ruleSummary(room.rules, room.lang)}>
      {ruleSummary(room.rules, room.lang)}
    </span>
  </div>
  <div class="seats">
    {#each seats as player, i (player?.id ?? i)}
      {#if player}
        <div class={['seat', { self: player.id === self }]}>
          <span title={player.name}>{player.name}</span><i>
            {player.id === self ? '你 · ' : ''}{player.id === room.host ? '房主' : '已就绪'}
          </i>
        </div>
      {:else}
        <div class="seat empty">{room.fill ? '空位 · 开局补 AI' : '等待加入'}</div>
      {/if}
    {/each}
  </div>
  <div class="bar">
    {#if host}
      <button class="btn primary" data-go="start" disabled={waiting} onclick={() => go('start')}>
        {@html icon('play')}开始比赛
      </button>
    {/if}
    <div class="who">
      {!host
        ? '等待房主开始'
        : waiting
          ? '至少需要两位玩家'
          : room.fill
            ? '补 AI · ' +
              (room.rules.format === 'chase'
                ? (room.pace ?? levels[room.skill]) + ' ' + paceUnit(room.lang)
                : difficulties[room.skill])
            : '所有人已就绪'}
    </div>
    <button class="textbtn" data-go="exit" onclick={() => go('exit')}>
      {@html icon('out')}离开房间
    </button>
  </div>
</div>
