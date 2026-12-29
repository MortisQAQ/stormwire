<script lang="ts">
  import { onMount } from 'svelte'
  import { openView } from '../art/view.ts'
  import Chase from './components/Chase.svelte'
  import Descent from './components/Descent.svelte'
  import Dispatch from './components/Dispatch.svelte'
  import watchUrl from '../../assets/watch.webp'
  import { levels, isPace } from '../core/bots.ts'
  import { quickPacks, raceView } from './course.ts'
  import { keyboard } from './keyboard.ts'
  import { Library, type Settings } from './library.ts'
  import { builtins, mods } from './catalog.ts'
  import { ModHost } from './mod-host.ts'
  import { RadioAudio } from './sound.ts'
  import { initialState, screenFor, PlaySession, type PresentationEvent } from './session.ts'
  import { invitedCode, inviteUrl, roomUrl, type Actions, type Panel, type UserAction } from './ui.ts'
  import Dialogs from './components/Dialogs.svelte'
  import Home from './components/Home.svelte'
  import Lobby from './components/Lobby.svelte'
  import Race from './components/Race.svelte'
  import Standings from './components/Standings.svelte'
  import Toolbar from './components/Toolbar.svelte'

  const lib = new Library(builtins, mods)
  let extensions: ModHost
  let surfaced = $state(false)
  let monitor: HTMLElement
  let modHint = $state('')
  const audio = new RadioAudio()
  let view: ReturnType<typeof openView>
  let input: HTMLInputElement
  let alert: HTMLDivElement
  // Links only preview built-in content. Room invitations take priority.
  const params = new URLSearchParams(location.search)
  const invited = invitedCode()
  const requested = Number(params.get('pace'))
  const trial = isPace(requested) && !invited
  const language = params.get('lang')
  const preview = invited
    ? undefined
    : lib.builtin.find(
        (p) =>
          p.id ===
          (params.get('pack') ??
            (language === 'zh' || language === 'en' ? quickPacks.fun[language][1] : '')),
      )
  let settings = $state.raw({ ...lib.settings, pace: trial ? requested : lib.settings.pace })
  // Preserve the course in pace-only links shared before 0.5.
  let pack = $state.raw(
    preview ?? (trial ? lib.builtin.find((p) => p.id === 'sounding') : undefined) ?? lib.pack,
  )
  let client = $state.raw(initialState())
  let panel = $state<Panel>()
  let notice = $state('')
  let toast = $state('')
  let wrongKey = $state('')
  let bulletin = $state('')
  let bulletinAt: number | undefined
  let dropped: string[] = []
  function announce(message: string) {
    bulletin = message
    bulletinAt = undefined
  }
  let renderer = $state('static')
  let clearToast = 0
  let missAt: number | undefined
  const s = $derived(client.match)
  const me = $derived(s?.racers.find((p) => p.id === client.self))
  const misprint = $derived(client.misprint?.index === me?.index ? client.misprint?.key : undefined)
  const mode = $derived(s && me ? screenFor(s, me, client.watching) : undefined)
  const race = $derived(s?.gates && me && mode === 'live' ? raceView(s, me) : undefined)
  const active = $derived(!!s && mode !== 'result')
  const chinese = $derived(s?.lang === 'zh' && mode === 'live' && !panel)
  const accepting = $derived(chinese && s?.phase === 'live')
  let lastClack = -1000
  function clack(key: string) {
    lastClack = performance.now()
    view.press(key)
    audio.key(key === ' ')
  }
  function refocus() {
    if (chinese && !document.hidden && document.activeElement !== input)
      input.focus({ preventScroll: true })
  }
  $effect(() => {
    if (!chinese) {
      if (input && document.activeElement === input) input.blur()
      return
    }
    // Anchor native IME candidates just below the sheet, outside the copy.
    const place = () => {
      const paper = monitor.getBoundingClientRect()
      input.style.setProperty('--ime-top', Math.min(innerHeight - 46, paper.bottom + 12) + 'px')
    }
    place()
    refocus()
    const observer = new ResizeObserver(place)
    observer.observe(monitor)
    window.addEventListener('resize', place)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
    }
  })
  const scene = $derived(!settings.night ? 'station' : !s && !client.room ? 'descent' : 'watch')
  $effect(() => {
    // Subscribe before onMount creates the renderer. Optional chaining on
    // the renderer would skip the first reactive read of the scene.
    const next = scene
    view?.scene(next)
  })
  const session = new PlaySession({
    update: (next) => {
      client = next
      dropped = []
      if (bulletin && next.match) {
        bulletinAt ??= next.match.now
        if (next.match.now - bulletinAt > 1750) bulletin = ''
      }
      if (wrongKey && next.match) {
        missAt ??= next.match.now
        if (next.match.now - missAt >= 680) wrongKey = ''
      }
    },
    effect: playCue,
    notice: notify,
  })

  function mix() {
    audio.set(settings.muted, settings.volume / 100, settings.weather / 100, settings.music / 100)
  }
  function remember(saved: boolean) {
    if (!saved) notify('本次更改仅在当前页面有效')
  }
  function apply(patch: Partial<Settings>) {
    Object.assign(lib.settings, patch)
    settings = { ...settings, ...patch }
    mix()
    audio.unlock()
    if ('reduced' in patch) {
      if (settings.reduced) alert.getAnimations().forEach((animation) => animation.cancel())
      view.motion(settings.reduced)
    }
    if ('mods' in patch) extensions.configure(mods, settings.mods)
    if ('quality' in patch) {
      view.quality(settings.quality)
      renderer = view.info().renderer
      if (settings.quality === 2 && renderer !== 'three')
        notify('此设备无法开启实时 3D，已切换到低功耗画面')
    }
    remember(lib.save())
  }
  function notify(message: string) {
    if (panel) {
      notice = message
      return
    }
    toast = message
    clearTimeout(clearToast)
    clearToast = window.setTimeout(() => (toast = ''), 2600)
  }
  function close() {
    panel = undefined
    notice = ''
    session.resume(performance.now())
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }
  function show(which: Panel) {
    if (active) session.pause(performance.now())
    toast = ''
    notice = ''
    panel = which
  }
  function screenCue(event: 'win' | 'lose' | 'pass' | 'miss') {
    if (settings.reduced || settings.night) return
    const good = event === 'win' || event === 'pass'
    const hue = event === 'win' ? '#ffb24f' : good ? '#61e7c8' : '#fc4c2e'
    const duration = event === 'miss' ? 330 : good ? 650 : 480
    alert.getAnimations().forEach((animation) => animation.cancel())
    alert.animate(
      [
        { boxShadow: 'inset 0 0 3px 3px ' + hue + ',inset 0 0 65px ' + hue + 'a8' },
        { boxShadow: 'inset 0 0 50px ' + hue + '00' },
      ],
      { duration, easing: 'ease-out' },
    )
  }
  function playCue(event: PresentationEvent) {
    extensions.dispatch(event)
    switch (event.type) {
      case 'key': {
        // Physical pinyin keys already fired their own mechanical sounds.
        // Touch and handwriting commits get a single confirmation stroke.
        if (s?.lang !== 'zh' || performance.now() - lastClack > 100) {
          view.press(event.key, event.wrong)
          audio.key(event.key === ' ')
        }
        missAt = undefined
        wrongKey = event.wrong ? event.key.slice(-1) : ''
        if (event.wrong) {
          audio.miss()
          screenCue('miss')
        }
        break
      }
      case 'count':
        wrongKey = ''
        audio.count(event.remaining === 0)
        break
      case 'pass':
        wrongKey = ''
        screenCue('pass')
        audio.ended(true)
        break
      case 'lose':
      case 'win':
        close()
        input.blur()
        screenCue(event.type)
        if (event.type === 'win') {
          view.vent(true)
          audio.vent(true)
        }
        audio.play(false)
        audio.ended(event.type === 'win')
        break
      case 'danger':
        audio.danger()
        break
      case 'eliminated':
        view.release(event.id, event.delay)
        audio.dropout(event.pan, event.delay, event.self)
        dropped.push(event.self ? '你' : event.name)
        announce(dropped.join('、') + ' 断讯')
        break
      case 'checkpoint':
        view.vent()
        audio.vent()
        audio.relay(1, 0.26, 0.92, 0.36)
        if (!dropped.length) announce('通过关闸 · 还剩 ' + event.left + ' 舱')
        break
      case 'overload':
        audio.overload()
        announce('过载 · ' + (event.rewind ? '回退 ' + event.rewind + ' 字' : '信号复位'))
        break
      case 'lead':
        audio.lead(event.ahead)
        if (!dropped.length && !bulletin) announce(event.ahead ? '夺回领先' : '领先易主')
        break
      case 'rival':
        audio.rival(event.pan, event.distance)
        break
      case 'joined':
      case 'start':
      case 'reset':
        close()
        wrongKey = ''
        input.blur()
        toast = ''
        announce('')
        alert.getAnimations().forEach((animation) => animation.cancel())
        surfaced = false
        view.reset()
        audio.resetEnd()
        audio.play(event.type === 'start')
        if (event.type === 'reset' && invitedCode())
          history.replaceState(null, '', location.pathname + location.search)
        break
    }
  }
  $effect(() => {
    if (!s || !me) {
      view?.standby(
        client.room?.pace ?? settings.pace,
        client.room?.fill ? 8 : client.room?.people.length,
        (client.room?.lang ?? pack.lang) === 'zh',
      )
      return
    }
    view?.sync(s, me, !!panel && !client.room, race?.alive, race?.rival?.id)
    audio.play(mode !== 'result' && (!!client.room || !panel), s.cutoff === 1, race?.pressure)
  })
  async function invite() {
    const room = client.room
    if (!room) return
    try {
      await navigator.clipboard.writeText(inviteUrl(room.code))
      notify('已复制邀请链接')
    } catch {
      if (client.room) show('invite')
    }
  }
  function go(action: UserAction) {
    audio.unlock()
    if (action !== 'sound') audio.click()
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur()
    switch (action) {
      case 'sound':
        apply({ muted: !settings.muted })
        audio.click()
        break
      case 'fullscreen':
        if (document.fullscreenElement) void document.exitFullscreen()
        else
          void document.documentElement.requestFullscreen().catch(() => notify('请允许此页面进入全屏'))
        break
      case 'solo':
      case 'again':
        view.press('enter')
        session.startSolo(
          pack,
          settings.skill,
          crypto.getRandomValues(new Uint32Array(1))[0],
          performance.now(),
          settings.pace,
        )
        break
      case 'exit':
        session.exit()
        break
      case 'close':
        if (panel === 'friends' && client.connecting) session.exit(false)
        close()
        break
      case 'watch':
        session.watch()
        break
      case 'start':
      case 'return':
        session.roomAction(action)
        break
      case 'invite':
        void invite()
        break
      default:
        show(action)
    }
  }
  const actions: Actions = {
    go,
    notice: notify,
    apply,
    skill(d) {
      close()
      apply({ skill: d, pace: levels[d] })
    },
    select(id) {
      const saved = lib.choose(id)
      pack = lib.pack
      close()
      remember(saved)
    },
    install(content) {
      try {
        const saved = lib.install(content)
        pack = lib.pack
        close()
        notify('已选用「' + pack.title + '」' + (saved ? '' : '，仅当前页有效'))
      } catch (error) {
        notify((error as Error).message)
      }
    },
    remove(id) {
      const saved = lib.remove(id)
      pack = lib.pack
      show('packs')
      remember(saved)
    },
    connect(request) {
      notice = ''
      apply({ call: request.name })
      const url = roomUrl()
      if (url) session.connect(url, request)
    },
  }
  function enterAction(): UserAction | undefined {
    if (!s && !client.room) return 'solo'
    if (!client.room && mode === 'result') return 'again'
    if (!s && client.room?.host === client.self && (client.room.people.length > 1 || client.room.fill))
      return 'start'
    return undefined
  }
  function visibility() {
    mix()
    if (document.hidden && !client.room && active && !panel) show('pause')
  }
  function focusKeys(e: PointerEvent) {
    if (
      active &&
      !panel &&
      e.target instanceof Element &&
      e.target.closest('#monitor') &&
      !e.target.closest('button')
    ) {
      audio.unlock()
      input.focus({ preventScroll: true })
    }
  }
  onMount(() => {
    extensions = new ModHost(
      monitor,
      (text) => (modHint = text),
      (id, error) => {
        console.error('Mod failed', id, error)
        notify('本地扩展已停用 · ' + id)
      },
    )
    extensions.configure(mods, settings.mods)
    view = openView(settings.quality, () => {
      surfaced = true
    })
    view.scene(scene)
    view.motion(settings.reduced)
    view.standby(settings.pace, 8, pack.lang === 'zh')
    renderer = view.info().renderer
    mix()
    if (invitedCode()) show('friends')
    const detach = keyboard(
      input,
      () => ({
        modal: !!panel,
        active,
        online: !!client.room,
        enter: enterAction(),
        lang: s?.lang,
        live: accepting,
      }),
      go,
      (key) => session.strike(key, performance.now()),
      notify,
      clack,
    )
    let frame = 0,
      lastStep = 0
    function animate(now: number) {
      frame = requestAnimationFrame(animate)
      if (document.hidden) return
      if (now - lastStep > 31) {
        lastStep = now
        session.tick(performance.now())
      }
      view.update(now)
    }
    frame = requestAnimationFrame(animate)
    return () => {
      cancelAnimationFrame(frame)
      detach()
      clearTimeout(clearToast)
      extensions.dispose()
      session.exit(false)
      audio.dispose()
      view.dispose()
    }
  })
</script>

<svelte:document onvisibilitychange={visibility} onpointerdown={focusKeys} />
<svelte:window
  onfocus={refocus}
  onclick={() => {
    if (chinese) refocus()
  }}
  onpagehide={() => {
    if (client.room || client.connecting) session.exit()
  }}
/>
<div id="vista" aria-hidden="true">
  <div
    id="watch"
    class={{
      danger: race && (race.danger || race.threatened) && race.underway,
      fault: !!wrongKey,
    }}
  >
    <img id="desk" src={watchUrl} alt="" />
    <canvas id="typebars" width="1020" height="549"></canvas>
    <i></i>
  </div>
  <div id="ocean">
    <div id="shaft"></div>
    <canvas id="cables"></canvas>
    <canvas id="rig"></canvas>
    <canvas id="bubbles"></canvas>
  </div>
  <!-- Keep the same stock, folds and water marks as the painted desk.
       Only the sheet crosses in front of the animated porthole. -->
  <svg id="stock" viewBox="519 238 629 238" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <clipPath id="sheet-edge">
        <path
          d="M522 476 L525 362 Q526 260 537 243 L540 241 L828 240 L832 243 L836 240 L1106 238 L1110 239 L1136 257 Q1140 282 1146 476 Z"
        />
      </clipPath>
    </defs>
    <image href={watchUrl} width="1672" height="941" clip-path="url(#sheet-edge)" />
  </svg>
  <div id="hood"></div>
  <div id="cabin">
    <canvas id="meters"></canvas>
    <canvas id="plungers"></canvas>
  </div>
  <div id="falloff"></div>
</div>
<Toolbar {active} online={!!client.room} muted={settings.muted} {go} />
<main bind:this={monitor} id="monitor" aria-label="深井电报机">
  <section id="content">
    {#if s && me && mode}
      {#if mode === 'live'}
        {#if settings.night}
          <Dispatch
            {s}
            p={me}
            {race}
            {wrongKey}
            {misprint}
            {modHint}
            {bulletin}
            advance={() => audio.carriage()}
          />
        {:else if race}
          <Chase
            {s}
            p={me}
            {race}
            onColumn={(x, advance) => {
              view.column(x, advance)
              if (advance) audio.carriage()
            }}
            {wrongKey}
            {misprint}
            {modHint}
            {bulletin}
          />
        {:else}
          <Race {s} p={me} online={!!client.room} {wrongKey} {misprint} {modHint} />
        {/if}
      {:else}
        <Standings
          {surfaced}
          night={settings.night}
          {s}
          p={me}
          {mode}
          {go}
          online={!!client.room}
          host={client.room?.host === client.self}
        />
      {/if}
    {:else if client.room}
      <Lobby room={client.room} self={client.self} {go} />
    {:else if settings.night}
      <Descent {pack} {settings} {actions} />
    {:else}
      <Home
        {pack}
        skill={settings.skill}
        pace={settings.pace}
        pick={actions.skill}
        select={actions.select}
        {go}
      />
    {/if}
  </section>
  <div id="alert" bind:this={alert} aria-hidden="true"></div>
</main>
{#if panel}
  <Dialogs
    {panel}
    {notice}
    online={!!client.match && !!client.room}
    invite={client.room ? inviteUrl(client.room.code) : ''}
    {settings}
    {actions}
    {pack}
    {lib}
    connecting={client.connecting}
    {renderer}
  />
{/if}
<div id="toast" role="status" hidden={!toast}>{toast}</div>
<input
  id="keys"
  bind:this={input}
  type="text"
  lang={chinese ? 'zh-CN' : 'en'}
  class={{ ime: chinese }}
  autocomplete="off"
  autocapitalize="off"
  autocorrect="off"
  spellcheck="false"
  aria-label={chinese ? '输入中文电文，选词上屏，标点自动跳过' : '输入英文电文'}
  tabindex="-1"
/>
