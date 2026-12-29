<script lang="ts">
  import sky from '../../../assets/descent.webp'
  import { createBrine } from '../../art/brine.ts'
  import { levels, difficulties, type Difficulty } from '../../core/bots.ts'
  import type { Pack } from '../../core/pack.ts'
  import { rulesFor, ruleSummary } from '../../core/rules.ts'
  import { passageLengths, quickChoice } from '../course.ts'
  import { paceUnit } from '../../core/language.ts'
  import LanguagePicker from './LanguagePicker.svelte'
  import type { Settings } from '../library.ts'
  import type { Actions } from '../ui.ts'
  let { pack, settings, actions }: { pack: Pack; settings: Settings; actions: Actions } = $props()
  const rules = $derived(rulesFor(pack.rules))
  const chase = $derived(rules.format === 'chase')
  const size = $derived(passageLengths(pack))
  const pace = $derived(chase ? settings.pace : levels[settings.skill])
  const quick = $derived(quickChoice(pack))
  const prev = $derived(levels.filter((v) => v < pace).length - 1)
  const next = $derived(levels.findIndex((v) => v > pace))
  let veil: HTMLCanvasElement
  $effect(() => {
    const ctx = veil.getContext('2d')!
    ctx.clearRect(0, 0, veil.width, veil.height)
    if (settings.reduced) return
    const brine = createBrine(1908)
    let handle = 0,
      last = 0
    function frame(now: number) {
      handle = requestAnimationFrame(frame)
      if (document.hidden || now - last < 55) return
      last = now
      ctx.clearRect(0, 0, veil.width, veil.height)
      brine.paint(ctx, veil.width, veil.height, now / 1000)
    }
    handle = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(handle)
  })
</script>

<div class="descent">
  <img alt="" src={sky} />
  <canvas bind:this={veil} width="1114" height="627" aria-hidden="true"></canvas>
  <h1><span class="visually-hidden">沉井八号 · Stormwire</span><img alt="" src={sky} /></h1>
  <div class="night-menu">
    <button class="send" data-go="solo" onclick={() => actions.go('solo')}>
      <i></i>开始发报 <small>ENTER　↵</small>
    </button>
    <div class="send-row">
      <LanguagePicker {pack} select={actions.select} />
    </div>
    <div class="tuning">
      <div class="lengths" role="group" aria-label="电文长度">
        {#each quick.lengths as id, i}
          {#if i}<i>/</i>{/if}
          <button
            aria-pressed={pack.id === id}
            data-go="length"
            data-id={id}
            onclick={() => actions.select(id)}
          >
            {['短报', '标准', '长报'][i]}
          </button>
        {/each}
      </div>
      <div class="night-rate" role="group" aria-label="对手配速">
        <button
          aria-label="调慢"
          data-go="slower"
          disabled={prev < 0}
          onclick={() => actions.skill(prev as Difficulty)}
        >
          ‹
        </button>
        <button data-go="skill" aria-label="对手配速和难度" onclick={() => actions.go('skill')}>
          {chase ? settings.pace + ' ' + paceUnit(pack.lang) : difficulties[settings.skill]}
        </button>
        <button
          aria-label="调快"
          data-go="faster"
          disabled={next < 0}
          onclick={() => actions.skill(next as Difficulty)}
        >
          ›
        </button>
      </div>
    </div>
    <div class="night-links">
      <button data-go="friends" onclick={() => actions.go('friends')}>好友房</button>
      <button
        data-go="packs"
        title={pack.title + ' · ' + size.range + ' 字 · ' + ruleSummary(rules, pack.lang)}
        onclick={() => actions.go('packs')}
      >
        题库工坊
      </button>
      <button data-go="help" onclick={() => actions.go('help')}>玩法</button>
    </div>
    {#if !quick.theme}
      <button class="night-selection" onclick={() => actions.go('packs')}>
        {pack.title}　{size.range} 字
      </button>
    {/if}
  </div>
</div>
