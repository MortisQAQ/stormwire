<script lang="ts">
  import { onMount } from 'svelte'
  import { wrapRows } from '../course.ts'
  let { text, index, ghost }: { text: string; index: number; ghost?: number } = $props()
  let box: HTMLDivElement
  let width = $state(37)
  onMount(() => {
    const update = () => (width = box.offsetWidth < 550 ? 22 : 37)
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
  const visible = $derived([lines[active - 1], lines[active], lines[active + 1], lines[active + 2]])
</script>

<div id="phrase" class="transmission" role="group" aria-label={text} bind:this={box}>
  {#each visible as row, position}
    <div class={['transmission-row', { 'focus-row': position === 1 }]} aria-hidden="true">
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
