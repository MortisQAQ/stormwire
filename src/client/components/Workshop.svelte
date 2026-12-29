<script lang="ts">
  import { icon } from '../icons.ts'
  import { passageLengths } from '../course.ts'
  import type { Library } from '../library.ts'
  import type { Panel, Actions } from '../ui.ts'
  import { maxPackBytes, sizeLimits, type Pack } from '../../core/pack.ts'
  import { languageName, type Language } from '../../core/language.ts'
  import {
    corrections,
    formats,
    defaults,
    ruleSummary,
    rulesFor,
    totalRounds,
    type Rules,
  } from '../../core/rules.ts'
  let { lib, pack, panel, actions }: { lib: Library; pack: Pack; panel: Panel; actions: Actions } =
    $props()
  let selected = $state('')
  let title = $state('')
  let lang = $state<Language>('en')
  let lines = $state('')
  let rules = $state<Rules>({ ...defaults })
  let fileInput = $state<HTMLInputElement>()
  let removing = $state<Pack>()
  const chase = $derived(rules.format === 'chase')
  const minimum = $derived(chase ? 1 : totalRounds(rules.format, 8))
  const bounds = $derived(sizeLimits(lang, chase).join('–'))
  const zh = $derived(lang === 'zh')
  const placeholders = [
    'listen to the sea',
    'the boat is coming home',
    'keep the fire burning through the night',
  ]
  function save() {
    const data = {
      version: 1,
      id: 'custom-' + Date.now().toString(36),
      lang,
      title: title.trim(),
      lines: lines
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
      rules,
    }
    actions.install(JSON.stringify(data))
  }
  async function fileChanged() {
    const file = fileInput?.files?.[0]
    if (fileInput) fileInput.value = ''
    if (!file) return
    if (file.size > maxPackBytes) {
      actions.notice('文件不能超过 32 KB')
      return
    }
    try {
      const content = await file.text()
      if (fileInput?.isConnected) actions.install(content)
    } catch {
      actions.notice('无法读取此文件')
    }
  }
  function edit(source?: Pack) {
    title = source?.title ?? ''
    lang = source?.lang ?? pack.lang
    lines = source?.lines.join('\n') ?? ''
    rules = rulesFor(source?.rules)
    selected = source?.id ?? ''
    actions.go('editor')
  }
</script>

{#if panel === 'packs'}
  <p>选择或制作中英文电文包。好友房使用房主的电文和规则。</p>
  <div class="radio-list">
    {#each lib.all as item (item.id)}
      <div class={['pack', { selected: item.id === pack.id }]}>
        <button
          data-go="choose"
          class="use"
          data-id={item.id}
          onclick={() => actions.select(item.id)}
          aria-pressed={item.id === pack.id}
        >
          <i class="mark"></i>
          <div>
            <div class="pack-title">
              <strong>{item.title}</strong>
              <span>
                {languageName[item.lang]} · {lib.builtin.includes(item) ? '内置' : '本地'} · {item.lines
                  .length}{item.rules?.format === 'chase'
                  ? '篇 · ' + passageLengths(item).range + ' 字'
                  : '句'}
              </span>
            </div>
            <span>{ruleSummary(rulesFor(item.rules), item.lang)}</span>
          </div>
        </button>
        <button
          class="smallcontrol"
          title="复制并修改"
          aria-label={'复制并修改 ' + item.title}
          data-go="fork"
          onclick={() => edit(item)}
        >
          {@html icon('copy')}
        </button>
        <button
          class="smallcontrol"
          title="导出 JSON"
          aria-label={'导出 ' + item.title}
          data-go="export"
          onclick={() => lib.export(item.id)}
        >
          {@html icon('down')}
        </button>
        {#if !lib.builtin.includes(item)}
          <button
            class="smallcontrol"
            title="移除"
            aria-label={'移除 ' + item.title}
            data-go="remove"
            onclick={() => {
              removing = item
              actions.go('remove')
            }}
          >
            {@html icon('trash')}
          </button>
        {/if}
      </div>
    {/each}
  </div>
  <div class="sample" lang={pack.lang} aria-label={'预览「' + pack.title + '」'}>
    {pack.lang === 'zh'
      ? pack.lines[0].slice(0, 48) + (pack.lines[0].length > 48 ? '…' : '')
      : pack.lines[0].length > 86
        ? pack.lines[0].slice(0, pack.lines[0].lastIndexOf(' ', 84)) + '…'
        : pack.lines[0]}
  </div>
  <div class="bar">
    <button class="btn primary" data-go="editor" onclick={() => edit()}>＋ 新建题库</button>
    <button class="btn" data-go="import" onclick={() => fileInput?.click()}>
      {@html icon('upload')}导入 JSON
    </button>
  </div>
  <input
    id="pack-file"
    type="file"
    accept=".json,application/json"
    hidden
    bind:this={fileInput}
    onchange={fileChanged}
  />
  <p class="sub">文件上限 32 KB。内容保存在本机，可导出文件分享。</p>
{:else if panel === 'editor'}
  <form
    oninput={() => actions.notice('')}
    onsubmit={(e) => {
      e.preventDefault()
      save()
    }}
  >
    <div class="pack-identity">
      <label>
        题库名称{selected ? ' · 新副本' : ''}
        <input
          id="title"
          type="text"
          placeholder="例如　海上日记"
          maxlength="24"
          autocomplete="off"
          bind:value={title}
        />
      </label>
      <label>
        打字语言
        <select id="pack-lang" bind:value={lang}>
          <option value="en">英文</option>
          <option value="zh">中文</option>
        </select>
      </label>
    </div>
    <div class="rulefields">
      <label>
        赛制
        <select id="format" bind:value={rules.format}>
          {#each Object.entries(formats) as [id, option]}<option value={id}>{option.name}</option>{/each}
        </select>
      </label>
      <label>
        {chase ? '过载时' : '打错时'}
        <select id="correction" bind:value={rules.onError}>
          {#each Object.entries(corrections) as [id, option]}<option value={id}>
              {zh && id === 'word'
                ? '回退 2 字'
                : zh && chase && id === 'line'
                  ? '回退 4 字'
                  : chase && id === 'line'
                    ? '回退 12 字'
                    : chase && id === 'word'
                      ? '词首，最多 6 字'
                      : option.name}
            </option>{/each}
        </select>
      </label>
      <label>
        {chase ? '信号格数' : '失误上限'}
        <select id="limit" bind:value={rules.maxErrors}>
          {#each [1, 2, 3, 4, 5] as count}<option value={count}>{count} 次</option>{/each}
        </select>
      </label>
    </div>
    <label for="sentences">{chase ? '每行一篇，至少一篇' : '每行一句，至少 ' + minimum + ' 句'}</label>
    <textarea
      id="sentences"
      {lang}
      spellcheck="false"
      placeholder={zh
        ? chase
          ? '电台收到第一封家书，纸上只有短短几个字。今晚风小，我们去码头等你。'
          : '今晚海上无风。\n船头的灯亮了。\n有人在岸边挥手。'
        : chase
          ? 'we are at the outer reef with one light and a little fuel left please keep the channel open until the boat arrives'
          : placeholders.join('\n')}
      bind:value={lines}></textarea>
    <p class="sub">
      {chase ? '每篇' : '每句'}
      {bounds}
      {zh
        ? '个汉字。可用，。！？、；：标点会自动印好，不计入字数。'
        : '个字符，只用英文字母和单空格。每个单词不超过 16 个字母。'}
    </p>
    <div class="bar">
      <button type="button" class="btn" data-go="packs" onclick={() => actions.go('packs')}>返回</button>
      <button class="btn primary" data-go="savepack">保存并选用</button>
    </div>
  </form>
{:else if panel === 'remove' && removing}
  <p>从这个浏览器移除「{removing.title}」？已导出的文件会保留。</p>
  <div class="bar">
    <button class="btn" data-go="packs" onclick={() => actions.go('packs')}>取消</button>
    <button
      class="btn primary"
      data-go="confirm"
      onclick={() => removing && actions.remove(removing.id)}
    >
      移除
    </button>
  </div>
{/if}
