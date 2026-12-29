<script lang="ts">
  import type { Pack } from '../../core/pack.ts'
  import { languageName, type Language } from '../../core/language.ts'
  import { quickChoice, quickPacks, themes, type Theme } from '../course.ts'
  import type { Actions } from '../ui.ts'

  let { pack, select }: { pack: Pack; select: Actions['select'] } = $props()
  const choices = ['en', 'zh'] as const
  const themeName = { fun: '趣味', sea: '深海' }
  const quick = $derived(quickChoice(pack))
  function choose(lang: Language, theme: Theme | undefined) {
    if (pack.lang === lang && quick.theme === theme) return
    select(quickPacks[theme ?? 'fun'][lang][quick.index])
  }
</script>

<span class="language-picker" role="group" aria-label="打字语言">
  {#each choices as lang}
    <button
      data-go="language"
      data-lang={lang}
      aria-pressed={pack.lang === lang}
      onclick={() => choose(lang, quick.theme)}
    >
      {languageName[lang]}
    </button>
  {/each}
</span>
<span class="language-picker" role="group" aria-label="电文主题">
  {#each themes as theme}
    <button
      data-go="theme"
      data-theme={theme}
      aria-pressed={quick.theme === theme}
      title={theme === 'fun' ? '日常趣事与文字陷阱，错字也要照打' : '深海电报站的故事'}
      onclick={() => choose(pack.lang, theme)}
    >
      {themeName[theme]}
    </button>
  {/each}
</span>
