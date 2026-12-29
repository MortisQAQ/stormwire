<script lang="ts">
  import RollingText from './RollingText.svelte'
  import { ranking, speed, accuracy, type Snapshot, type Player } from '../../core/match.ts'
  import { correctionName } from '../../core/rules.ts'
  import { paceUnit } from '../../core/language.ts'
  import { two, asClock } from '../ui.ts'
  let {
    s,
    p,
    online,
    wrongKey,
    misprint,
    modHint,
  }: { s: Snapshot; p: Player; online: boolean; wrongKey: string; misprint?: string; modHint: string } =
    $props()
  const ready = $derived(s.phase === 'ready')
  const left = $derived(Math.max(0, s.until - s.now))
  const remaining = $derived(s.rules.maxErrors - p.errors)
  const racers = $derived(s.order.map((id) => s.racers.find((r) => r.id === id)!))
  const ordered = $derived(ranking(s))
  const rank = $derived(ordered.findIndex((q) => q.id === p.id) + 1)
  const challenger = $derived(ordered.filter((r) => r.id !== p.id && r.status !== 'out')[s.cutoff - 1])
  const done = $derived(p.index === s.text.length)
  const filled = $derived(racers.filter((q) => q.status === 'safe').length)
  const guide = $derived.by(() => {
    if (ready) return '准备 · ' + Math.ceil(left / 1000)
    if (done) return '已发出 · 等待结算'
    if (wrongKey)
      return (
        '错键 ' +
        (wrongKey === ' ' ? '空格' : wrongKey.toUpperCase()) +
        ' · ' +
        (remaining === 1 ? '再错即断讯' : correctionName(s.rules.onError, s.lang))
      )
    if (s.text[p.index] === ' ') return '按空格键'
    if (remaining === 1) return '再错一次即断讯'
    if (!p.index) return s.lang === 'zh' ? '照上行打 · 标点免打' : '照上行打 · ␣ 为空格'
    if (rank > s.cutoff) {
      const gap = ordered[s.cutoff - 1].index - p.index
      return gap > 0 ? '距晋级线 ' + gap + ' 字符' : '进度持平 · 抢先一步'
    }
    if (filled) return '还剩 ' + (s.cutoff - filled) + ' 个名额'
    return modHint || (online ? '同步发报' : '')
  })
</script>

<div class={['heat', { ready, miss: !!wrongKey, risk: remaining <= 1 && !ready }]}>
  <div class="heathead">
    <div>
      <b class="phase">ROUND {two(s.round)} / {two(s.rounds)}</b><span class="sep"></span>
      <span class="target">{s.cutoff === 1 ? '决胜轮 · 率先完成' : '前 ' + s.cutoff + ' 名晋级'}</span>
    </div>
    <div class="clockgroup">
      <span class="lives">
        <span>信号</span>
        <span id="lamps" role="img" aria-label={'剩余 ' + remaining + ' 次机会'}>
          {#each Array(s.rules.maxErrors) as _, i}<i class={{ off: i >= remaining }}></i>{/each}
        </span>
      </span>
      <span class={['clock', { critical: left <= 5000 && !ready }]} id="timer">
        {ready ? Math.ceil(left / 1000) + ' s' : asClock(left)}
      </span>
    </div>
  </div>
  {#key s.round}
    <div class="typebox">
      <RollingText text={s.text} marks={s.marks} index={p.index} {misprint} />
    </div>
  {/key}
  <div class="distance">
    <i id="myline" style:width={(100 * p.index) / s.text.length + '%'}></i>
    {#if challenger && !ready && challenger.index > 0}
      <span
        class={['cutline', { behind: rank > s.cutoff }]}
        aria-hidden="true"
        style:left={(100 * challenger.index) / s.text.length + '%'}
      ></span>
    {/if}
  </div>
  <div class="hudline">
    <div>
      <b id="myrank" class={{ danger: rank > s.cutoff && !ready }}>
        {ready ? '准备发报' : done ? '已完成' : '#' + rank + ' / ' + racers.length}
      </b>
      <span id="typed">{p.index} / {s.text.length}</span>
    </div>
    <span
      class={['guidance', { countdown: ready, danger: !ready && (remaining <= 1 || !!wrongKey) }]}
      id="guide"
    >
      {guide}
    </span>
    <div>
      <b id="speed">{speed(p, s)}</b>
      {paceUnit(s.lang)}<span class="sep"></span><b id="accurate">{accuracy(p)}%</b> 准确率
    </div>
  </div>
  <div id="board" data-count={racers.length}>
    {#each racers as racer (racer.id)}
      <div class={['racer', racer.status, { self: racer.id === p.id }]}>
        <div class="racer-name">
          <span>{racer.id === p.id ? '你' : racer.name}</span>
          {#if racer.bot}<small>AI</small>{/if}
          <b>
            {racer.status === 'out'
              ? '断讯'
              : racer.status === 'safe'
                ? '✓'
                : Math.floor((100 * racer.index) / s.text.length) + '%'}
          </b>
        </div>
        <div class="rail"><i style:width={(100 * racer.index) / s.text.length + '%'}></i></div>
      </div>
    {/each}
  </div>
</div>
