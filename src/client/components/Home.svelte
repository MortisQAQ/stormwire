<script lang="ts">
  import { icon } from '../icons.ts'
  import { totalRounds, rulesFor, ruleSummary } from '../../core/rules.ts'
  import { difficulties, levels, type Difficulty } from '../../core/bots.ts'
  import type { Pack } from '../../core/pack.ts'
  import type { Actions } from '../ui.ts'
  import { passageLengths } from '../course.ts'
  import { paceScale, paceUnit } from '../../core/language.ts'
  import LanguagePicker from './LanguagePicker.svelte'
  let {
    pack,
    skill,
    pace,
    pick,
    select,
    go,
  }: {
    pack: Pack
    skill: Difficulty
    pace: number
    pick: Actions['skill']
    select: Actions['select']
    go: Actions['go']
  } = $props()
  const rules = $derived(rulesFor(pack.rules))
  const lengths = $derived(passageLengths(pack))
  const seconds = $derived(Math.round((lengths.average * paceScale(pack.lang)) / pace / 1000))
</script>

<div class="homecopy">
  <div class="eyebrow">打字大逃杀 <span>STATION 08</span></div>
  <div class="home-title">
    <h1>沉井八号</h1>
    <span class="dispatch-stamp">急电</span>
  </div>
  <p class="orders">
    海底电报站进水，电池只够一舱上浮。<br />照稿发报，落后的舱会被<strong>依次断电</strong>。
  </p>
  <p class="subtitle">
    {#if rules.format === 'chase'}
      <LanguagePicker {pack} {select} /><i>/</i>约 {lengths.average} 字
    {:else}
      <LanguagePicker {pack} {select} /><i>/</i><b>{totalRounds(rules.format, 8)}</b> 轮淘汰
    {/if}
  </p>
  <div class="bar">
    <button class="btn primary" data-go="solo" onclick={() => go('solo')}>
      {@html icon('play')}开始发报 <kbd>Enter</kbd>
    </button>
    <button class="btn" data-go="friends" onclick={() => go('friends')}>
      {@html icon('group')}好友房间
    </button>
  </div>
</div>
<div class="tuner">
  <div class="dial-label">
    <span>对手配速</span>
    <b>{rules.format === 'chase' ? pace + ' ' + paceUnit(pack.lang) : '难度'}</b>
  </div>
  <div class="pace-grid" role="group" aria-label="对手配速">
    {#each levels as level, i}
      <button
        data-go="pace"
        data-id={i}
        aria-pressed={rules.format === 'chase' ? pace === level : skill === i}
        onclick={() => pick(i as Difficulty)}
        aria-label={difficulties[i] +
          (rules.format === 'chase' ? ' ' + level + ' ' + paceUnit(pack.lang) : '')}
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
    <b>
      {rules.format === 'chase' ? pace + ' ' + paceUnit(pack.lang) : difficulties[skill]}
    </b>{@html icon('swap')}
  </button>
  <button
    class="textbtn"
    data-go="packs"
    title={pack.title + ' · ' + ruleSummary(rules, pack.lang)}
    onclick={() => go('packs')}
  >
    {@html icon('folder')}题库工坊 <b>{pack.title}</b>{@html icon('next')}
  </button>
  <button class="textbtn" data-go="help" onclick={() => go('help')}>{@html icon('help')}玩法说明</button>
</div>
