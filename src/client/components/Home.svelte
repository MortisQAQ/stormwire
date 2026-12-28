<script lang="ts">
  import Radar from './Radar.svelte'
  import { icon } from '../icons.ts'
  import { totalRounds, rulesFor, ruleSummary } from '../../core/rules.ts'
  import type { Pack } from '../../core/pack.ts'
  import type { Actions } from '../ui.ts'
  let { pack, skill, go }: { pack: Pack; skill: string; go: Actions['go'] } = $props()
  const rules = $derived(rulesFor(pack.rules))
</script>

<div class="homecopy">
  <div class="eyebrow">TYPING ROYALE</div>
  <h1>打字大逃杀</h1>
  <p class="subtitle">
    <b>8</b> 座电台<i>/</i><b>{totalRounds(rules.format, 8)}</b> 轮淘汰<i>/</i>仅限英文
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
<Radar />
<div class="baseline">
  <button class="textbtn" data-go="skill" onclick={() => go('skill')}>
    {@html icon('level')}难度 <b>{skill}</b>{@html icon('swap')}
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
