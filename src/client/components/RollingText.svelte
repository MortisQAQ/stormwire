<script lang="ts">
  import { onMount } from 'svelte'
  import { carriageX } from '../../art/optics.ts'
  import { wrapRows } from '../course.ts'
  let {
    text,
    index,
    ghost,
    onColumn,
    paper = false,
  }: {
    text: string
    index: number
    ghost?: number
    paper?: boolean
    onColumn: (x: number, advance: boolean) => void
  } = $props()
  let box: HTMLDivElement
  let columns = $state(37)
  const width = $derived(paper ? 28 : columns)
  onMount(() => {
    if (paper) return
    const update = () => (columns = box.offsetWidth < 550 ? 22 : 37)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(box)
    return () => observer.disconnect()
  })
  const lines = $derived(wrapRows(text, width))
  const active = $derived(
    Math.max(
      0,
      lines.findIndex((row) => row.start + row.text.length > Math.min(index, text.length - 1)),
    ),
  )
  const start = $derived(paper ? Math.max(0, active - 1) : active - 1)
  const visible = $derived(Array.from({ length: paper ? 3 : 4 }, (_, i) => lines[start + i]))
  // The guide rides on the rail beneath the paper, never inside the line.
  let highRow = 0,
    lastWidth = 0
  $effect(() => {
    const column = index - (lines[active]?.start ?? index)
    // Reflow, a correction or a second crossing of the same row are silent.
    const advance = width === lastWidth && active > highRow
    highRow = width === lastWidth ? Math.max(highRow, active) : active
    lastWidth = width
    onColumn(paper ? column : carriageX(column, width), advance)
  })
</script>

<div
  id="phrase"
  class={paper ? 'typescript' : 'transmission'}
  role="group"
  aria-label={text}
  bind:this={box}
>
  {#each visible as row, position}
    <div
      class={[paper ? 'type-row' : 'transmission-row', { 'focus-row': start + position === active }]}
      aria-hidden="true"
    >
      {#if row}
        {#each row.text.split('') as c, i}
          <span
            class={[
              'char',
              {
                typed: row.start + i < index,
                current: row.start + i === index,
                gap: c === ' ',
                ghost: row.start + i === ghost,
              },
            ]}
          >
            {c}
          </span>
        {/each}
      {/if}
    </div>
  {/each}
</div>
