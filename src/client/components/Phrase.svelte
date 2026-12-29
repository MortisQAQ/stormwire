<script lang="ts">
  import { onMount } from 'svelte'
  import type { Marks } from '../../core/language.ts'
  let { text, index, marks }: { text: string; index: number; marks?: Marks } = $props()
  let phrase: HTMLDivElement
  const words = $derived(
    marks
      ? Array.from(text, (word, offset) => ({ word, offset }))
      : Array.from(text.matchAll(/[a-z]+ ?/g), (m) => ({ word: m[0], offset: m.index! })),
  )
  // Refit at the start of a round or when the available space changes, never on a key.
  function fit() {
    let font = 36
    const box = phrase.parentElement!
    const limit = box.clientHeight - 6
    phrase.style.fontSize = font + 'px'
    while ((phrase.offsetHeight > limit || phrase.scrollWidth > box.clientWidth + 1) && font > 15) {
      phrase.style.fontSize = --font + 'px'
    }
  }
  onMount(() => {
    const size = new ResizeObserver(fit)
    size.observe(phrase.parentElement!)
    fit()
    let active = true
    void document.fonts.ready.then(() => {
      if (active) fit()
    })
    return () => {
      size.disconnect()
      active = false
    }
  })
</script>

<div class="typebox">
  <div
    class="phrase"
    id="phrase"
    bind:this={phrase}
    role="group"
    lang={marks ? 'zh-CN' : 'en'}
    aria-label={text}
  >
    {#each words as token}
      <span class="word">
        {#each token.word as ch, j}<span
            class={[
              'char',
              { gap: ch === ' ', typed: token.offset + j < index, current: token.offset + j === index },
            ]}
          >
            {ch}
          </span>{#if marks?.[token.offset + j]}<span class="han-stop">
              {marks[token.offset + j]}
            </span>{/if}{/each}
      </span>
    {/each}
  </div>
</div>
