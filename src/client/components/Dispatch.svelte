<script lang="ts">
  import { accuracy, ranking, speed, type Player, type Snapshot } from '../../core/match.ts'
  import { correctionName } from '../../core/rules.ts'
  import { recovery } from '../../core/chase.ts'
  import { paceUnit } from '../../core/language.ts'
  import type { RaceView } from '../course.ts'
  import { asClock, two } from '../ui.ts'
  import RollingText from './RollingText.svelte'

  let {
    s,
    p,
    race,
    wrongKey,
    misprint,
    modHint,
    bulletin,
    advance,
  }: {
    s: Snapshot
    p: Player
    race?: RaceView
    wrongKey: string
    misprint?: string
    modHint: string
    bulletin: string
    advance: () => void
  } = $props()
  let details = $state(false)
  const ready = $derived(s.phase === 'ready')
  const zh = $derived(s.lang === 'zh')
  const recoverAfter = $derived(recovery(s.lang))
  const left = $derived(s.until - s.now)
  const remaining = $derived(s.rules.maxErrors - p.errors)
  // Use the host's order and cut. Legacy packs can have safe seats between rounds.
  const ordered = $derived(race?.ordered ?? ranking(s).filter((q) => s.order.includes(q.id)))
  const alive = $derived(race?.alive ?? ordered.filter((q) => q.status !== 'out'))
  const rank = $derived(race?.rank ?? alive.findIndex((q) => q.id === p.id) + 1)
  const rival = $derived(race?.rival ?? alive.filter((q) => q.id !== p.id)[s.cutoff - 1])
  const gap = $derived(rival ? p.index - rival.index : 0)
  const behind = $derived(!ready && rank > s.cutoff && (alive[0]?.index ?? 0) > 4)
  const urgent = $derived(behind || (race?.threatened && race.nearGate))
  const delta = $derived(
    !rival || ready
      ? ''
      : !gap
        ? '并肩'
        : (gap > 0 ? '领先 ' : behind ? '差 ' : '落后 ') + Math.abs(gap) + ' 字',
  )
  const notice = $derived.by(() => {
    if (ready) return (zh ? '切换中文输入法　' : '准备　') + Math.max(1, Math.ceil(left / 1000))
    if (wrongKey && bulletin.startsWith('过载')) return bulletin
    if (wrongKey)
      return remaining === 1
        ? race
          ? '再错将过载'
          : '再错将断讯'
        : race
          ? zh
            ? '错字「' + wrongKey + '」· 补打'
            : '错键 · 补打'
          : correctionName(s.rules.onError, s.lang)
    if (left <= 10000) return '倒计时　' + asClock(left)
    if (bulletin) return bulletin
    if (!p.index) return zh ? '照上行打 · 标点免打' : '照上行打 · ␣ 为空格'
    if (race && (race.nearGate || (behind && race.approaching)))
      return (s.cutoff === 1 ? '冲刺' : '前 ' + s.cutoff + ' 名晋级') + '　·　' + race.left + ' 字'
    if (modHint) return modHint
    if (p.errors && race) return '连对 ' + (recoverAfter - (p.streak % recoverAfter)) + ' 字恢复一格'
    if (!race) return s.cutoff === 1 ? '决胜轮' : '第 ' + s.round + ' 轮 · 前 ' + s.cutoff + ' 名晋级'
    return ''
  })
  const percent = (at: number) => (100 * at) / s.text.length + '%'
</script>

<div
  class={[
    'heat',
    'dispatch',
    { ready, miss: !!wrongKey, urgent, behind, duel: s.cutoff === 1, risk: remaining === 1 },
  ]}
  data-stage={s.round}
  data-position={rank}
  data-gap={gap}
>
  <div class="dispatch-line">
    <button
      id="myrank"
      aria-expanded={details}
      aria-controls="radio-log"
      title="各舱战况"
      aria-label={ready ? '查看各舱战况' : '第 ' + rank + ' 名，共 ' + alive.length + ' 舱，查看战况'}
      onclick={(e) => {
        details = !details
        e.currentTarget.blur()
      }}
    >
      {ready ? '— —' : two(rank)} / {two(alive.length)}
    </button>
    <div class="ink-route" aria-label="电文进度">
      <i id="myline" style:width={percent(p.index)}></i>
      {#each s.gates ?? [] as gate, i}
        <i class={['ink-gate', { next: i + 1 === s.round }]} style:left={percent(gate)}></i>
      {/each}
      {#each alive as q (q.id)}
        <i
          class={['ink-seat', { me: q.id === p.id, tracked: q === rival }]}
          style:left={percent(q.index)}
        ></i>
      {/each}
    </div>
    <span><b id="speed">{speed(p, s)}</b> {paceUnit(s.lang)}</span>
  </div>
  {#key s.gates ? 0 : s.round}
    <RollingText
      paper
      {misprint}
      text={s.text}
      marks={s.marks}
      index={p.index}
      ghost={!ready && (alive[0]?.index ?? 0) > 3 ? rival?.index : undefined}
      onColumn={(_, rolled) => {
        if (rolled) advance()
      }}
    />
  {/key}
  <div class="dispatch-foot">
    <div id="lamps" role="img" aria-label={'剩余 ' + remaining + ' 格信号'}>
      {#each Array(s.rules.maxErrors) as _, i}<i class={{ off: i >= remaining }}></i>{/each}
    </div>
    <b id="guide" title={notice}>{notice}</b>
    <span class="delta" title={rival?.name}>
      {ready ? (s.cutoff === 1 ? '决胜' : '前 ' + s.cutoff + ' 名') : delta}
    </span>
  </div>
  <div id="radio-log" class={details ? 'radio-log' : 'visually-hidden'}>
    <div class="radio-stats">
      <span id="typed">{p.index} / {s.text.length}</span>
      <span id="timer">{asClock(left)}</span>
      <span id="accurate">{accuracy(p)}%</span>
    </div>
    {#if details}
      <div class="radio-seats">
        {#each ordered as q (q.id)}
          <div class={{ out: q.status === 'out', me: q.id === p.id, tracked: q === rival }}>
            <span>{q.id === p.id ? '你' : q.name}</span>
            <b>
              {q.status === 'out'
                ? '断讯'
                : q.status === 'safe'
                  ? '晋级'
                  : q.id === p.id
                    ? '#' + rank
                    : q.index === p.index
                      ? '并肩'
                      : (q.index > p.index ? '+' : '−') + Math.abs(q.index - p.index)}
            </b>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>
