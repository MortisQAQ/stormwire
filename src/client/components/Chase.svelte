<script lang="ts">
  import { berth } from '../../art/line.ts'
  import RollingText from './RollingText.svelte'
  import { accuracy, speed, type Player, type Snapshot } from '../../core/match.ts'
  import { recovery } from '../../core/chase.ts'
  import { paceUnit } from '../../core/language.ts'
  import type { RaceView } from '../course.ts'
  import { asClock } from '../ui.ts'

  let {
    s,
    p,
    race,
    onColumn,
    wrongKey,
    misprint,
    modHint,
    bulletin,
  }: {
    s: Snapshot
    p: Player
    race: RaceView
    onColumn: (x: number, advance: boolean) => void
    wrongKey: string
    misprint?: string
    modHint: string
    bulletin: string
  } = $props()
  const ready = $derived(s.phase === 'ready')
  const recoverAfter = $derived(recovery(s.lang))
  const quota = $derived(Math.min(race.alive.length, s.cutoff))
  const remaining = $derived(s.rules.maxErrors - p.errors)
  const urgent = $derived(!ready && race.underway && (race.danger || race.threatened))
  const clock = $derived(
    s.until - s.now <= 15000
      ? asClock(s.until - s.now)
      : asClock(Math.floor((s.now - s.start) / 1000) * 1000),
  )
  const behind = $derived(!ready && race.danger && race.lead.index >= 5)
  const distance = $derived(Math.abs(race.gap))
  const target = $derived.by(() => {
    if (ready) return '准备发报'
    if (!race.rival) return '等待确认'
    if (!race.gap) return '与 ' + race.rival.name + ' 持平'
    if (behind) return '距安全线 ' + distance + ' 字'
    return (race.gap > 0 ? '领先 ' : '落后 ') + race.rival.name + ' ' + distance + ' 字'
  })
  const duel = $derived(race.alive.length === 2 && !!race.rival)
  const dial = $derived(50 + Math.min(12, Math.max(-12, race.gap)) * 4)
  const seat = $derived(s.racers.findIndex((q) => q.id === p.id))
  const stations = $derived(
    s.racers.map((q) => ({ q, self: q.id === p.id, out: q.status === 'out', gap: q.index - p.index })),
  )
  const hint = $derived.by(() => {
    if (ready) return '准备 · ' + Math.max(1, Math.ceil((s.until - s.now) / 1000))
    if (wrongKey && bulletin.startsWith('过载')) return bulletin
    if (wrongKey)
      return (
        '错键 ' +
        (wrongKey === ' ' ? '空格' : wrongKey.toUpperCase()) +
        ' · ' +
        (remaining === 1 ? '再错将过载' : '补打亮起的字符')
      )
    if (bulletin) return bulletin
    if (!p.index) return s.lang === 'zh' ? '照上行打 · 标点免打' : '照上行打 · ␣ 为空格'
    if (urgent && race.nearGate) return race.danger ? '冲刺！追上安全线' : '守住席位！'
    if (p.errors) return '再连对 ' + (recoverAfter - (p.streak % recoverAfter)) + ' 字恢复一格'
    if (s.cutoff === 1 && race.approaching) return '最后冲刺'
    return modHint || (s.text[p.index] === ' ' ? '按空格键' : '')
  })
</script>

<div
  class={[
    'heat',
    'chase',
    {
      ready,
      miss: !!wrongKey,
      risk: remaining === 1,
      urgent,
      behind,
      duel: s.cutoff === 1,
      siren: race.nearGate,
    },
  ]}
  data-stage={s.round}
  data-position={race.rank}
>
  <div class="chase-header">
    <div class="pursuit">
      <b id="myrank">{ready ? '—' : '#' + race.rank}<small> / {race.alive.length}</small></b>
      <span class="advantage">{target}</span>
    </div>
    <div class="gate-status">
      <span>{s.cutoff === 1 ? '决胜冲刺' : '前 ' + quota + ' 名晋级'}</span>
      <b class={{ hot: race.nearGate }}>{s.cutoff === 1 ? '距终点' : '关闸还差'} {race.left} 字</b>
    </div>
    <div class="instruments">
      <div id="lamps" role="img" aria-label={'剩余 ' + remaining + ' 格信号'}>
        {#each Array(s.rules.maxErrors) as _, i}<i class={{ off: i >= remaining }}></i>{/each}
      </div>
      <span
        class={['clock', { critical: s.until - s.now < 10000 && !ready }]}
        id="timer"
        title={ready ? '准备' : s.until - s.now <= 15000 ? '超时倒计时' : '已用时间'}
      >
        {ready ? Math.ceil((s.until - s.now) / 1000) + ' s' : clock}
      </span>
    </div>
  </div>
  <div class="route" aria-label="电文进度">
    <div class="wire">
      <i id="myline" style:width={(100 * p.index) / s.text.length + '%'}></i>
      {#each s.gates || [] as gate, i}
        <i
          class={['gate', { next: i + 1 === s.round, passed: i + 1 < s.round }]}
          style:left={(100 * gate) / s.text.length + '%'}
        ></i>
      {/each}
      {#each s.racers as station, i (station.id)}
        <i
          class={[
            'beacon',
            {
              out: station.status === 'out',
              local: station.id === p.id,
              tracked: station.id === race.rival?.id,
              leader: station === race.lead,
            },
          ]}
          style:left={(100 * station.index) / s.text.length + '%'}
          style:--lane={i % 2 === 0 ? '-4px' : '4px'}
        ></i>
      {/each}
    </div>
  </div>
  <RollingText
    {misprint}
    {onColumn}
    marks={s.marks}
    text={s.text}
    index={p.index}
    ghost={!ready && race.lead.index > 3 ? race.rival?.index : undefined}
  />
  <div class="telemetry">
    <span id="typed">{p.index} / {s.text.length}</span>
    <b
      id="guide"
      class={{ danger: !!wrongKey || (!bulletin && urgent && race.left < 25), news: !!bulletin }}
    >
      {hint}
    </b>
    <span><b id="speed">{speed(p, s)}</b> {paceUnit(s.lang)}　<b id="accurate">{accuracy(p)}%</b></span>
  </div>
  <div
    id="stations"
    class={{ headtohead: duel }}
    data-count={s.racers.length}
    aria-label="与各舱相差的字符数"
  >
    {#if duel}
      <div class={['duel-meter', { trailing: race.gap < 0 }]} style:--offset={dial + '%'}>
        <div class="ticks"><i></i></div>
        <span>
          {ready
            ? '最后两舱'
            : race.gap === 0
              ? '并肩'
              : (race.gap > 0 ? '领先 ' : '落后 ') + Math.abs(race.gap) + ' 字'}
        </span>
      </div>
    {/if}
    {#each stations as { q, self, out, gap }, i (q.id)}
      <div
        class={['station', { self, out, tracked: !ready && q.id === race.rival?.id }]}
        data-berth={berth(i, seat)}
        title={q.name + (q.bot ? ' · AI' : '')}
      >
        <div class="callsign">{self ? '你' : q.name}</div>
        {#if duel && !out}<span class="duel-speed">{speed(q, s)} {paceUnit(s.lang)}</span>{/if}
        <div class="margin">
          {out
            ? '断讯'
            : ready
              ? q.bot
                ? 'AI'
                : '在线'
              : self
                ? '#' + race.rank
                : gap > 0
                  ? '+' + gap
                  : gap < 0
                    ? '−' + -gap
                    : '并肩'}
        </div>
      </div>
    {/each}
  </div>
</div>
