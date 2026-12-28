<script lang="ts">
  import Radar from './Radar.svelte'
  import { icon } from '../icons.ts'
  import { totalRounds, rulesFor, ruleSummary } from '../../core/rules.ts'
  import { difficulties, levels, type Difficulty } from '../../core/bots.ts'
  import type { Pack } from '../../core/pack.ts'
  import type { Actions } from '../ui.ts'
  import { passageLengths } from '../course.ts'
  let {
    pack,
    skill,
    pace,
    pick,
    go,
  }: { pack: Pack; skill: Difficulty; pace: number; pick: Actions['skill']; go: Actions['go'] } =
    $props()
  const rules = $derived(rulesFor(pack.rules))
  const lengths = $derived(passageLengths(pack))
  const seconds = $derived(Math.round((lengths.average * 12) / pace))
</script>

<div class="homecopy">
  <div class="eyebrow">TYPING ROYALE</div>
  <h1>打字大逃杀</h1>
  <p class="subtitle">
    {#if rules.format === 'chase'}
      <b>8</b> 台追逐<i>/</i>英文约 {lengths.average} 字<i>/</i>领先累积
    {:else}
      <b>8</b> 座电台<i>/</i><b>{totalRounds(rules.format, 8)}</b> 轮淘汰<i>/</i>仅限英文
    {/if}
  </p>
  <div class="bar">
    <button class="btn primary" data-go="solo" onclick={() => go('solo')}>
      {@html icon('play')}单人开局 <kbd>Enter</kbd>
    </button>
    <button class="btn" data-go="friends" onclick={() => go('friends')}>
      {@html icon('group')}好友房间
    </button>
  </div>
</div>
<div class="tuner">
  <Radar />
  <div class="dial-label">
    <span>对手配速</span>
    <b>{rules.format === 'chase' ? pace + ' WPM' : '难度'}</b>
  </div>
  <div class="pace-grid" role="group" aria-label="对手配速">
    {#each levels as level, i}
      <button
        data-go="pace"
        data-id={i}
        aria-pressed={rules.format === 'chase' ? pace === level : skill === i}
        onclick={() => pick(i as Difficulty)}
        aria-label={difficulties[i] + (rules.format === 'chase' ? ' ' + level + ' WPM' : '')}
      >
        {#if rules.format === 'chase'}<b>{level}</b>{/if}<span>{difficulties[i]}</span>
      </button>
    {/each}
  </div>
  <small>
    {#if rules.format === 'chase'}
      按此配速打完约 {seconds >= 60 ? Math.floor(seconds / 60) + ' 分 ' : ''}{seconds % 60} 秒
    {:else}
      每轮对手都会加速
    {/if}
  </small>
</div>
<div class="baseline">
  <button class="textbtn" data-go="skill" onclick={() => go('skill')}>
    {@html icon('level')}{rules.format === 'chase' ? '调速' : '难度'}
    <b>{rules.format === 'chase' ? pace + ' WPM' : difficulties[skill]}</b>{@html icon('swap')}
  </button>
  <button
    class="textbtn"
    data-go="packs"
    title={pack.title + ' · ' + ruleSummary(rules)}
    onclick={() => go('packs')}
  >
    {@html icon('folder')}题库工坊 <b>{pack.title}</b>{@html icon('next')}
  </button>
  <button class="textbtn" data-go="help" onclick={() => go('help')}>{@html icon('help')}玩法说明</button>
</div>
