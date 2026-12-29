import plan from './plan.json'
import { createBells } from './bell.ts'
import { Moorings } from './line.ts'
import { clearAt } from './ascent.ts'
import { ocean } from './water.ts'
import { framing, watchFrame } from './optics.ts'
import { typewriter } from './typewriter.ts'
import { instruments } from './instruments.ts'
import { speed, type Snapshot, type Player } from '../core/match.ts'
import shaftUrl from '../../assets/shaft.webp'
import stationUrl from '../../assets/station.webp'

type Renderer = ReturnType<typeof createBells>
type Scene = 'descent' | 'station' | 'watch'
function accelerates() {
  const probe = document.createElement('canvas')
  const gl = probe.getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  const dbg = gl?.getExtension('WEBGL_debug_renderer_info')
  const renderer = gl && dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : ''
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return !!gl && !/llvmpipe|swiftshader|software|basic render/i.test(renderer)
}

export function openView(preference = 1, onSurface?: () => void) {
  const node = (id: string) => document.getElementById(id)!
  const canvas = (id: string) => node(id) as HTMLCanvasElement
  const screen = node('monitor')
  const vista = node('vista')
  const windowBox = node('ocean')
  const main = canvas('rig')
  const panel = node('cabin')
  const roller = node('hood')
  const cables = canvas('cables').getContext('2d')!
  const bubbles = canvas('bubbles').getContext('2d')!
  const meters = canvas('meters').getContext('2d')!
  const keys = canvas('plungers').getContext('2d')!
  const handlers = new AbortController()
  const { signal } = handlers
  let dirty = true,
    paused = false,
    still = false,
    lost = false,
    enabled = false
  let rising: number | undefined
  let time = 4.2,
    updated = 0,
    drawn = -100,
    hit = -1
  let setting = preference,
    acceleration: boolean | undefined,
    rig: Renderer | undefined
  let width = 0,
    height = 0
  const invalidate = () => {
    dirty = true
  }
  const rack = instruments(meters, keys, invalidate)
  const desk = node('watch')
  const sheet = node('stock')
  const action = typewriter(canvas('typebars').getContext('2d')!, node('desk') as HTMLImageElement)
  let scene: Scene = 'station'
  const fleet = new Moorings()
  const water = ocean(cables, bubbles, invalidate)
  const image = 'url("' + stationUrl + '")'
  panel.style.backgroundImage = roller.style.backgroundImage = image
  node('shaft').style.backgroundImage = 'url("' + shaftUrl + '")'
  function switchRenderer(q: number) {
    setting = q
    if (q >= 1 && acceleration === undefined) acceleration = accelerates()
    enabled = !lost && (q > 1 || (q === 1 && !!acceleration))
    if (enabled && !rig) {
      try {
        rig = createBells(main, false, !acceleration)
      } catch {
        acceleration = false
        enabled = false
      }
    }
    document.body.classList.toggle('online-gpu', enabled)
    invalidate()
  }
  function resize() {
    const w = window.innerWidth,
      h = window.innerHeight
    const f = framing(w, h)
    const watch = watchFrame(w, h)
    const night = scene !== 'station'
    width = night ? watch.glass.width : f.width
    height = night ? watch.glass.height : f.height
    document.body.classList.toggle('narrow', f.narrow && !night)
    screen.style.top = f.center + 'px'
    screen.style.setProperty('--scale', String(f.scale))
    if (night) {
      for (const [el, rect] of [
        [desk, watch.desk],
        [sheet, watch.sheet],
        [windowBox, watch.glass],
      ] as const) {
        el.style.left = rect.x + 'px'
        el.style.top = rect.y + 'px'
        el.style.width = rect.width + 'px'
        el.style.height = rect.height + 'px'
      }
      if (scene === 'watch') {
        screen.style.left = watch.paper.x + 'px'
        screen.style.top = watch.paper.y + 'px'
        screen.style.width = watch.paper.width + 'px'
        screen.style.height = watch.paper.height + 'px'
        screen.style.setProperty('--below-paper', h - watch.paper.y - watch.paper.height + 'px')
      }
    } else {
      const plate = 'translate(-50%,-50%) scale(' + f.front + ')'
      for (const el of [panel, roller]) {
        el.style.width = plan.width + 'px'
        el.style.height = plan.height + 'px'
        el.style.transform = plate
      }
      panel.style.top = f.origin + 'px'
      roller.style.top = f.first + (181 - plan.screen.cy) * f.front + 'px'
      vista.style.setProperty('--edge', String(Math.round(plan.width * 0.5 * f.front)) + 'px')
      windowBox.style.top = f.top + 'px'
      windowBox.style.left = ''
    }
    windowBox.style.width = width + 'px'
    windowBox.style.height = height + 'px'
    node('shaft').style.height = Math.max(height + 158 * f.front, width / 3) + 'px'
    const ratio = Math.min(window.devicePixelRatio, 1.8, Math.sqrt(1100000 / (width * height)))
    const dpr = setting < 1 ? Math.min(ratio, 0.95) : ratio
    for (const ctx of [bubbles, cables]) {
      ctx.canvas.width = Math.ceil(width * dpr)
      ctx.canvas.height = Math.ceil(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    const k = Math.max(0.66, Math.min(1.5, f.front * devicePixelRatio))
    for (const [ctx, x, y, cw, ch] of [
      [meters, 810, 230, 1620, 520],
      [keys, 480, -200, 960, 300],
    ] as const) {
      ctx.canvas.width = Math.ceil(cw * k)
      ctx.canvas.height = Math.ceil(ch * k)
      ctx.setTransform(k, 0, 0, k, x * k, y * k)
    }
    if (enabled && scene !== 'descent')
      rig?.resize(
        width,
        height,
        !acceleration ? Math.min(0.85, dpr) : Math.min(2, dpr * (setting > 1 ? 1.4 : 1)),
      )
    invalidate()
  }
  switchRenderer(preference)
  main.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault()
      lost = true
      switchRenderer(setting)
    },
    { signal },
  )
  main.addEventListener(
    'webglcontextrestored',
    () => {
      lost = false
      switchRenderer(setting)
      resize()
    },
    { signal },
  )
  window.addEventListener('resize', resize, { signal })
  resize()
  document.fonts.ready.then(invalidate)

  function update(now: number) {
    if (document.hidden || scene === 'descent') return
    const dt = updated ? Math.max(0, Math.min(0.12, (now - updated) / 1000)) : 0
    updated = now
    if (!paused) time += dt
    if (paused && !dirty) return
    const drawWater =
      dirty || (!still && now - drawn >= (setting < 1 ? 53 : enabled && !acceleration ? 71 : 31))
    if (drawWater) {
      const poses = fleet.frame(time, width, height, still, scene !== 'station')
      if (enabled && !vista.hasAttribute('data-surface')) rig?.draw(poses)
      if (still && rising !== undefined) rising = Math.min(rising, time - clearAt - 0.01)
      const ascent = rising === undefined ? -1 : still ? clearAt : time - rising
      const arrived = water.draw(
        still ? 4.2 : time,
        poses,
        width,
        height,
        !enabled,
        still,
        ascent,
        scene !== 'station',
      )
      if (arrived && !vista.hasAttribute('data-surface')) {
        vista.setAttribute('data-surface', '')
        onSurface?.()
      }
      const bells = String(poses.filter((p) => p.dropped < 0).length)
      const track = String(poses.find((p) => p.rival)?.slot ?? -1)
      if (windowBox.dataset.bells !== bells) windowBox.dataset.bells = bells
      if (windowBox.dataset.track !== track) windowBox.dataset.track = track
      drawn = now
    }
    if (scene !== 'station') action.draw(time)
    else if (drawWater || time - hit < 0.22 || still) rack.draw(time, still, dirty)
    dirty = false
  }
  return {
    dispose() {
      handlers.abort()
      rig?.dispose()
      document.body.classList.remove('online-gpu', 'narrow', 'still', 'night')
      delete document.body.dataset.scene
    },
    update,
    scene(next: Scene) {
      if (scene === next && document.body.dataset.scene) return
      scene = next
      document.body.dataset.scene = scene
      document.body.classList.toggle('night', scene !== 'station')
      screen.style.left = screen.style.width = screen.style.height = ''
      action.reset()
      resize()
    },
    reset() {
      action.reset()
      water.reset()
      fleet.reset()
      rack.reset()
      paused = false
      time = 4.2
      hit = -1
      rising = undefined
      delete vista.dataset.surface
      delete vista.dataset.outcome
      vista.classList.remove('duel')
      invalidate()
    },
    release(id: string, delay: number) {
      fleet.release(id, time + (still ? 0 : delay))
      invalidate()
    },
    press(key: string, wrong = false) {
      hit = time
      if (!still) {
        if (scene === 'station') rack.press(key, wrong, time)
        else action.press(key, wrong, time)
        water.strike(time)
      }
    },
    column(x: number, advance = false) {
      rack.column(x)
      if (advance && !still) rack.ring(time)
    },
    standby(speed: number, seats = 8, hanzi = false) {
      fleet.idleSeats = seats
      rack.signal(speed, 0, seats, true, hanzi)
      invalidate()
    },
    vent(surfacing = false) {
      rack.release(time)
      if (!still) water.vent(time, surfacing)
    },
    sync(s: Snapshot, me: Player, freeze: boolean, alive?: Player[], rival?: string) {
      const out = me.status === 'out'
      const danger =
        s.phase === 'live' && (alive?.[0]?.index ?? 0) > (s.lang === 'zh' ? 2 : 10)
          ? alive?.slice(s.cutoff)
          : undefined
      const changed = fleet.sync(s.racers, me.id, time, danger, s.phase === 'live' ? rival : undefined)
      if (!alive) rack.column(0)
      const count = alive?.length ?? s.racers.filter((p) => p.status !== 'out').length
      rack.signal(
        speed(me, s),
        out ? 3 : Math.floor((3 * me.errors) / s.rules.maxErrors),
        count,
        !out,
        s.lang === 'zh',
      )
      if (paused !== freeze || (still && changed)) invalidate()
      paused = freeze
      const outcome = out ? 'cut' : s.winner === me.id ? 'rise' : 'live'
      if (vista.dataset.outcome !== outcome) {
        vista.dataset.outcome = outcome
        rising = outcome === 'rise' ? time : undefined
        invalidate()
      }
      vista.classList.toggle('duel', s.cutoff === 1 && s.phase === 'live')
    },
    motion(off: boolean) {
      still = off
      if (still) action.reset()
      document.body.classList.toggle('still', still)
      invalidate()
    },
    quality(q: number) {
      if (q === setting) return
      switchRenderer(q)
      resize()
    },
    info() {
      return { renderer: enabled ? 'three' : 'static', quality: setting }
    },
  }
}
