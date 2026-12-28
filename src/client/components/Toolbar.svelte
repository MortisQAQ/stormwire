<script lang="ts">
  import { icon } from '../icons.ts'
  import type { Actions, UserAction } from '../ui.ts'
  let {
    active,
    online,
    muted,
    go,
  }: { active: boolean; online: boolean; muted: boolean; go: Actions['go'] } = $props()
  let fullscreen = $state(!!document.fullscreenElement)
</script>

<svelte:document onfullscreenchange={() => (fullscreen = !!document.fullscreenElement)} />
{#snippet tool(action: UserAction, label: string, img: string)}
  <button class="tool" data-go={action} aria-label={label} title={label} onclick={() => go(action)}>
    {@html icon(img)}
  </button>
{/snippet}
<header>
  <div class="wordmark" aria-label="Stormwire">
    <svg viewBox="0 0 50 46" aria-hidden="true" fill="currentColor">
      <path d="M25 0 11 23h12l-6 23 21-29H26L35 0Z" /><path
        d="M13 5A23 23 0 0 0 8 37l3-3A19 19 0 0 1 16 8zm25 2-2 4a18 18 0 0 1-4 29l2 3A22 22 0 0 0 38 7Z"
      /><path
        d="m14 14-2-2A15 15 0 0 0 12 32l2-3a11 11 0 0 1 0-15Zm24 1-2 3a11 11 0 0 1-4 14l-3 5a15 15 0 0 0 9-22Z"
      />
    </svg><span>STORM<span>WIRE</span></span>
  </div>

  <nav id="tools" aria-label="系统控制">
    {#if active}{@render tool(
        online ? 'leave' : 'pause',
        online ? '离开比赛' : '暂停比赛',
        online ? 'out' : 'pause',
      )}{/if}
    {@render tool('sound', muted ? '打开声音' : '关闭声音', muted ? 'muted' : 'sound')}
    {@render tool('settings', '舱内设置', 'gear')}
    {#if document.fullscreenEnabled}
      {@render tool('fullscreen', fullscreen ? '退出全屏' : '全屏', fullscreen ? 'shrink' : 'full')}
    {/if}
  </nav>
</header>
