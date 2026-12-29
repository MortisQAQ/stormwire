<script lang="ts">
  import { ranking, accuracy, speed, type Snapshot, type Player } from '../../core/match.ts'
  import { paceUnit } from '../../core/language.ts'
  import type { screenFor } from '../session.ts'
  import { type Actions, two, asClock } from '../ui.ts'
  import { icon } from '../icons.ts'
  let {
    s,
    p,
    online,
    surfaced,
    night,
    host,
    mode,
    go,
  }: {
    s: Snapshot
    p: Player
    online: boolean
    surfaced: boolean
    night: boolean
    host: boolean
    mode: ReturnType<typeof screenFor>
    go: Actions['go']
  } = $props()
  const win = $derived(s.winner === p.id)
  let scores = $state(false)
  const still = $derived(s.phase !== 'over')
  const margin = $derived.by(() => {
    if (!s.gates) return ''
    if (win) {
      const runnerUp = s.racers.find((q) => q.place === 2)
      if (!runnerUp?.cut) return '最后在线'
      return runnerUp.cut.gap ? '领先 ' + runnerUp.cut.gap + ' 字' : '同进度胜出'
    }
    if (!p.cut) return ''
    if (p.cut.tie)
      return { misses: '同进度 · 错键较多', time: '同进度 · 对方先到', seat: '同分 · 按席位定序' }[
        p.cut.tie
      ]
    return (p.place === 2 ? '落后 ' : '距安全线 ') + p.cut.gap + ' 字'
  })
  const note = $derived(
    {
      errors: p.errors + ' 次失误，信号耗尽',
      slow: '晋级名额已满',
      timeout: '超时未晋级',
      leave: '已离开房间',
      '': '频道已关闭',
    }[p.loss],
  )
  const left = $derived(s.until - s.now)
</script>

{#snippet metrics()}
  <div class="metrics">
    <div><strong>{speed(p, s)}</strong> {paceUnit(s.lang)}</div>
    <div><strong>{accuracy(p)}%</strong> 准确率</div>
    <div><strong>{p.misses}</strong> 失误</div>
  </div>
{/snippet}
{#if mode === 'pass'}
  <div class="pass">
    <div class="eyebrow">SIGNAL RECEIVED</div>
    <h2>成功晋级</h2>
    <p>第 {s.round} 轮 · 第 {p.place} 名</p>
    {@render metrics()}
    <div id="wait">
      {s.phase === 'break'
        ? '下一轮将在 ' + Math.ceil(left / 1000) + ' 秒后开始'
        : '等待其他舱位 · ' + asClock(left)}
    </div>
  </div>
{:else if mode === 'watch'}
  <div class="spectate">
    <div class="heathead">
      <div><b class="phase">LIVE / {two(s.round)}</b>　观战中</div>
      <button class="textbtn" data-go="exit" onclick={() => go('exit')}>
        {@html icon('out')}退出观战
      </button>
    </div>
    <p id="observed">
      {s.gates
        ? '领跑 · ' + ranking(s)[0].name + '　' + ranking(s)[0].index + ' / ' + s.text.length + ' 字'
        : s.phase === 'break'
          ? '下一轮即将开始'
          : s.text}
    </p>
    <div id="observe-board">
      {#each ranking(s).filter((q) => s.order.includes(q.id)) as q (q.id)}
        <div class="row">
          <div>
            {q.name}{#if q.bot}<small>AI</small>{/if}
          </div>
          <div class="rail"><i style:width={(q.index * 100) / s.text.length + '%'}></i></div>
          <span>
            {q.status === 'out'
              ? '断讯'
              : q.status === 'safe'
                ? '已晋级'
                : q.index + ' / ' + s.text.length}
          </span>
        </div>
      {/each}
    </div>
  </div>
{:else}
  <div class="result">
    <div class="endcopy">
      <div class={['eyebrow', { red: !win }]}>
        {win ? (surfaced ? 'SIGNAL ANSWERED' : 'ASCENT CLEARED') : 'POWER CUT'}
      </div>
      <h2>
        {win
          ? surfaced
            ? '救援船已抵达'
            : '你的舱正在上浮'
          : s.gates && p.place === 2 && p.cut && p.cut.gap > 0 && p.cut.gap <= 10
            ? '只差 ' + p.cut.gap + ' 字夺冠'
            : '你的舱已断讯'}
      </h2>
      <p>
        <b>第 {p.place} 名</b>　{s.gates
          ? p.index + ' / ' + s.text.length + ' 字 · ' + (margin || note)
          : win
            ? '上浮电路已接通'
            : note}
      </p>
      {@render metrics()}
      <div class="bar">
        {#if !online}
          <button class="btn primary" data-go="again" onclick={() => go('again')}>
            {@html icon('redo')}再来一局 <kbd>Enter</kbd>
          </button>
        {:else if still}
          <button class="btn primary" data-go="watch" onclick={() => go('watch')}>继续观战</button>
        {:else if host}
          <button class="btn primary" data-go="return" onclick={() => go('return')}>返回房间</button>
        {:else}
          <small>等待房主返回房间</small>
        {/if}
        <button class="textbtn" data-go="exit" onclick={() => go('exit')}>
          {@html icon('home')}返回首页
        </button>
        {#if night}
          <button
            class="textbtn"
            data-go="scores"
            aria-expanded={scores}
            aria-controls="ranking"
            onclick={() => (scores = !scores)}
          >
            战况
          </button>
        {/if}
      </div>
    </div>
    <div
      id="ranking"
      class={[
        'standings',
        { course: !!s.gates, 'visually-hidden': night && !scores, 'radio-log': night && scores },
      ]}
    >
      <div class="boardtitle">
        {still ? (online ? '实时战况' : '出局时战况') : s.winner ? '本局排名' : '全员断讯'}<small>
          {s.gates ? 'STAGE' : 'ROUND'}
          {two(still && !online && p.outAt ? p.outAt : s.round)}
        </small>
      </div>
      {#each ranking(s) as q, i (q.id)}
        <div class={['row', { self: p.id === q.id }]}>
          <b>{still && q.status === 'typing' ? '·' : two(q.place || i + 1)}</b>
          <div>
            {q.id === p.id ? '你' : q.name}{#if q.bot}<small>AI</small>{/if}
          </div>
          <span>
            {s.gates
              ? q.index + ' 字 · ' + (q.id === s.winner ? '冠军' : q.status === 'out' ? '断讯' : '在线')
              : q.id === s.winner
                ? '冠军'
                : q.status === 'out'
                  ? '第 ' + q.outAt + ' 轮出局'
                  : q.status === 'safe'
                    ? '已晋级'
                    : '在线'}
          </span>
        </div>
      {/each}
    </div>
  </div>
{/if}
