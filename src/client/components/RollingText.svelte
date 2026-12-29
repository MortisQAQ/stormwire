<script lang="ts">
  import { onMount } from 'svelte'
  import { carriageX } from '../../art/optics.ts'
  import { wrapRows } from '../course.ts'
  import type { Marks } from '../../core/language.ts'
  let {
    text,
    marks,
    index,
    misprint,
    ghost,
    onColumn,
    paper = false,
  }: {
    text: string
    marks?: Marks
    index: number
    misprint?: string
    ghost?: number
    paper?: boolean
    onColumn?: (x: number, advance: boolean) => void
  } = $props()
  let box: HTMLDivElement
  let columns = $state(37)
  const width = $derived(marks ? (paper ? 17 : columns === 22 ? 12 : 20) : paper ? 28 : columns)
  onMount(() => {
    if (paper) return
    const update = () => (columns = box.offsetWidth < 550 ? 22 : 37)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(box)
    return () => observer.disconnect()
  })
  const lines = $derived(wrapRows(text, width, marks))
  const active = $derived(
    lines.findIndex((row) => row.start + row.text.length > Math.min(index, text.length - 1)),
  )
  const row = $derived(lines[active])
  const end = $derived(row.start + row.text.length)
  const depth = $derived(Math.min(paper ? 3 : 1, lines.length - 1))
  function cells(line: { start: number; text: string }) {
    return Array.from(line.text, (c, i) => ({
      c,
      at: line.start + i,
      stop: marks?.[line.start + i],
    }))
  }
  const copy = $derived(cells(row))
  const upcoming = $derived(lines.slice(active + 1, active + 1 + depth).map(cells))
  // The engine advances only on a match. Its accepted prefix is exactly the
  // ink on this line, including a partial IME commit and any host correction.
  const printed = $derived.by(() => {
    const ink = copy.slice(0, index - row.start)
    if (index < text.length) ink.push({ c: misprint ?? '', at: index, stop: undefined })
    return ink
  })
  let highRow = 0,
    lastWidth = 0
  $effect(() => {
    if (!onColumn) return
    let column = index - row.start
    if (marks) for (let i = row.start; i < index; i++) if (marks[i]) column += 0.5
    // Reflow, a correction or a second crossing of the same row are silent.
    const advance = width === lastWidth && active > highRow
    highRow = width === lastWidth ? Math.max(highRow, active) : active
    lastWidth = width
    onColumn(paper ? column : carriageX((column * columns) / width, columns), advance)
  })
</script>

<div
  id="phrase"
  class={['paired-copy', paper ? 'typescript' : 'transmission']}
  lang={marks ? 'zh-CN' : 'en'}
  role="group"
  aria-label={text}
  data-start={row.start}
  data-end={end}
  data-depth={depth}
  bind:this={box}
>
  {#snippet stopCell(stop: string | undefined)}
    {#if stop}<span class={['han-stop', { centered: '；：！？'.includes(stop) }]}>{stop}</span>{/if}
  {/snippet}
  <div class="type-row focus-row" role="group" aria-label="当前原稿">
    {#each copy as { c, at, stop }}
      <span class={['char', { current: at === index, gap: c === ' ', ghost: at === ghost }]}>
        {c}
      </span>{@render stopCell(stop)}
    {/each}
  </div>
  <div class="type-row imprint" role="group" aria-label="你的输入">
    {#each printed as { c, at, stop }}
      <span
        class={[
          'char',
          {
            typed: at < index,
            'type-caret': at === index,
            mistake: at === index && !!misprint,
            gap: c === ' ',
          },
        ]}
      >
        {c}
      </span>{@render stopCell(stop)}
    {/each}
  </div>
  {#if depth}
    <div class="read-ahead" role="group" aria-label="后续原稿">
      {#each upcoming as line}
        <div class="next-copy">
          {#each line as { c, at, stop }}
            <span class={['char', { ghost: at === ghost }]}>{c}</span>{@render stopCell(stop)}
          {/each}
        </div>
      {/each}
    </div>
  {/if}
</div>
