import { createRadio } from './radio.ts'
import { bakedRadio } from './baked.ts'
import { randomSource } from '../core/pack.ts'
import skyUrl from '../../assets/squall.webp'

export interface Cabinet {
  dispose(): void
  resize(w: number, h: number, scale: number, tilt: number, dpr: number): void
  press(key: string, wrong: boolean, time: number): void
  render(time: number, dx: number, dy: number, errors: number, reduce: boolean): void
}

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export function openView(preference = 1) {
  const $ = (id: string) => document.getElementById(id)!
  const glass = $('rain') as HTMLCanvasElement
  const weather = glass.getContext('2d')!
  const main = $('rig') as HTMLCanvasElement
  const screen = $('monitor')
  const sky = $('ocean')
  sky.style.backgroundImage = 'url("' + skyUrl + '")'
  const baked = bakedRadio($('fallback'))
  let radio: Cabinet | undefined
  const handlers = new AbortController()
  const { signal } = handlers
  let lost = false
  function available() {
    const probe = document.createElement('canvas')
    const gl = probe.getContext('webgl2', { failIfMajorPerformanceCaveat: true })
    const dbg = gl?.getExtension('WEBGL_debug_renderer_info')
    const renderer = gl && dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : ''
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl && !/llvmpipe|swiftshader|software|basic render/i.test(renderer)
  }
  let usable: boolean | undefined
  let setting = preference
  function configure(q: number) {
    setting = q
    if (q === 1 && usable === undefined) usable = available()
    const enabled = q > 1 || (q === 1 && !!usable)
    if (enabled && !radio && !lost)
      try {
        radio = createRadio(main)
      } catch {
        usable = false
      }
    document.body.classList.toggle('online-gpu', !!radio && !lost && enabled)
  }
  configure(preference)
  main.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault()
      lost = true
      document.body.classList.remove('online-gpu')
    },
    { signal },
  )
  main.addEventListener(
    'webglcontextrestored',
    () => {
      lost = false
      configure(setting)
      resize()
    },
    { signal },
  )
  const rand = randomSource(4365)
  const rain = Array.from({ length: 200 }, () => ({
    x: rand(),
    y: rand(),
    v: rand() * 0.65 + 0.5,
    length: rand() * 15 + 4,
  }))
  const drops = Array.from({ length: 202 }, () => ({
    x: rand(),
    y: rand(),
    v: rand() ** 5,
    r: 0.35 + rand() ** 3 * 3,
  }))
  let w = 0,
    h = 0,
    scale = 1,
    tilt = 0,
    small = false,
    skyTop = 0,
    skyW = 1,
    skyX = 0
  let zoom = 0,
    target = 0,
    reduce = false,
    quality = 1,
    dirt = true
  let dx = 0,
    dy = 0,
    tx = 0,
    ty = 0,
    errors = 0,
    lastUpdate = 0,
    lastFrame = -1000,
    flash = -500,
    lightning = false
  let lastRain = 0,
    clock = 0
  let pressure = 0
  const resize = () => {
    w = window.innerWidth
    h = window.innerHeight
    small = w / h < 1.025 || (w < 705 && h > 485)
    document.body.classList.toggle('narrow', small)
    // Keep the lighthouse framed inside the fixed-width cabin on very wide monitors.
    const short = clamp((720 - h) / 300)
    const base = small ? Math.max(w / 960, h / 834) : Math.min(h / (900 - 176 * short), w / 1130)
    const compact = Math.max(0.45, Math.min((w - 34) / 404, (h - 93) / 414, 1.46))
    const center = small
      ? Math.min(h - 23 - 207 * compact, Math.max(66 + 207 * compact, h * 0.583))
      : h * 0.5
    scale = base * (1 + zoom * (small ? 0.06 : 0.155))
    tilt = small ? (center - h * 0.5) / scale - 55 : -31 * zoom
    screen.style.top = (small ? center : h * 0.5 + (72 + tilt) * scale) + 'px'
    screen.style.setProperty('--scale', String(small ? compact : scale))
    document.body.style.setProperty('--edge', 1150 * scale + 'px')
    document.body.style.setProperty('--rail', center - 207 * compact + 'px')
    skyW = small
      ? Math.max(w * 1.05, h * 1.71)
      : Math.max(h * 1.71, Math.min(w * 1.024, base * 1650), base * 1510)
    skyTop = small
      ? -h * 0.02
      : Math.min(-6, h * 0.5 - 487 * base - (skyW - 1638 * base) * 0.205 + short * 70 * base)
    skyX = (w - skyW) * (small ? 0.8 : 0.5)
    sky.style.width = skyW + 'px'
    sky.style.height = skyW / 3 + 'px'
    sky.style.left = skyX + 'px'
    sky.style.top = skyTop + 'px'
    document.body.style.setProperty('--lamp-x', skyX + skyW * 0.788 + 'px')
    document.body.style.setProperty('--lamp-y', skyTop + skyW * 0.0267 * 3 + 'px')
    if (glass.width !== w || glass.height !== Math.ceil(h * 0.61)) {
      glass.width = w
      glass.height = Math.ceil(h * 0.61)
    }
    radio?.resize(w, h, scale, tilt, Math.min(devicePixelRatio, Math.sqrt(2450000 / (w * h))) * quality)
    baked.resize(scale, tilt)
    dirt = true
  }
  const drawRain = (t: number) => {
    const c = weather,
      H = glass.height
    c.clearRect(0, 0, w, H)
    c.lineCap = 'round'
    for (const s of rain) {
      const y = ((s.y + t * s.v * 0.00115) % 1) * H,
        x = ((s.x + 2 - (y * 0.33) / w) % 1) * w
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x - s.length * 0.32, y + s.length)
      c.lineWidth = s.v * 0.88
      c.strokeStyle = 'rgba(197,227,238,' + (0.051 + s.v * 0.08) + ')'
      c.stroke()
    }
    for (const d of drops) {
      const y = ((d.y + t * d.v * 0.000067) % 1) * H,
        r = d.r * (w / 1450) ** 0.27,
        x = d.x * w + Math.sin(y * 0.05 + d.x * 32) * 0.62
      c.beginPath()
      c.ellipse(x, y, r * 0.87, r + d.v * 2, 0.19, 0, Math.PI * 2)
      c.fillStyle = 'rgba(6,25,32,.20)'
      c.fill()
      if (r > 1.2) {
        c.strokeStyle = 'rgba(215,239,255,.32)'
        c.lineWidth = 0.65
        c.beginPath()
        c.arc(x, y, r * 0.75, 0.5, 2.68)
        c.stroke()
        c.fillStyle = '#ddfdff66'
        c.fillRect(x - r * 0.45, y - r * 0.54, 1, 1)
      }
    }
  }
  function update(now: number) {
    if (document.hidden) return
    const dt = Math.min(now - lastUpdate, 120)
    lastUpdate = now
    if (Math.abs(zoom - target) > 0.001) {
      zoom = reduce ? target : zoom + (target - zoom) * (1 - Math.exp(-dt * 0.009))
      if (Math.abs(zoom - target) < 0.001) zoom = target
      resize()
    }
    if (!reduce) clock += dt
    if ((!reduce && now - lastRain > 38) || dirt) {
      drawRain(clock)
      lastRain = now
      sky.style.transform = 'translate(' + dx * -4 + 'px,' + dy * -1.6 + 'px)'
      const beat = (clock % 19000) / 1000
      const pulse = (beat > 13.6 && beat < 13.76) || (beat > 13.94 && beat < 14.12)
      if (lightning !== pulse) {
        lightning = pulse
        sky.classList.toggle('lit', pulse)
      }
    }
    const move = Math.abs(tx - dx) + Math.abs(ty - dy)
    const interval = reduce ? 500 : move > 0.006 || now - flash < 250 ? 15 : 48
    if (now - lastFrame < interval && !dirt) return
    if (!reduce && move < 0.003 && now - flash > 900 && !dirt && now - lastFrame < 83) return
    dx += (tx - dx) * (1 - Math.exp(-dt * 0.009))
    dy += (ty - dy) * (1 - Math.exp(-dt * 0.009))
    if (radio && document.body.classList.contains('online-gpu')) {
      if (!reduce && lastFrame > 0 && now - lastFrame > 110 && now - lastFrame < 650 && move > 0.01)
        pressure++
      if (pressure >= 6 && quality > 0.65) {
        quality = 0.64
        resize()
        pressure = 0
      }
      radio.render(now, dx, dy, errors, reduce)
    }
    lastFrame = now
    dirt = false
  }
  window.addEventListener('resize', resize, { signal })
  window.addEventListener(
    'pointermove',
    (e) => {
      if (!reduce && e.pointerType === 'mouse') {
        tx = clamp(e.clientX / w) * 2 - 1
        ty = clamp(e.clientY / h) * 2 - 1
      }
    },
    { signal },
  )
  resize()
  return {
    dispose() {
      handlers.abort()
      radio?.dispose()
      document.body.classList.remove('online-gpu', 'still', 'narrow')
    },
    update,
    inGame(on: boolean) {
      target = on ? 1 : 0
    },
    press(key: string, wrong = false) {
      flash = performance.now()
      if (radio && document.body.classList.contains('online-gpu')) radio.press(key, wrong, flash)
      else baked.press(key, wrong, reduce)
      dirt = true
    },
    signal(x: number) {
      if (errors !== x) {
        errors = x
        dirt = true
        baked.signal(x)
      }
    },
    motion(off: boolean) {
      reduce = off
      document.body.classList.toggle('still', reduce)
      if (reduce) {
        tx = ty = dx = dy = 0
        sky.classList.remove('lit')
        lightning = false
      }
      dirt = true
    },
    quality(q: number) {
      quality = Math.min(1, q)
      configure(q)
      resize()
    },
    info() {
      return { renderer: document.body.classList.contains('online-gpu') ? 'three' : 'static', quality }
    },
  }
}
