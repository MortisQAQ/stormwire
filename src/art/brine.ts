import { randomSource } from '../core/pack.ts'

export interface BrineOverlay {
  paint(c: CanvasRenderingContext2D, width: number, height: number, time: number): void
  surge(x: number, y: number, size: number, time: number): void
  reset(): void
}

const PI = Math.PI,
  TAU = PI * 2,
  MAX_SURGES = 7,
  SURGE_LIFE = 4.4
const C_CAUSTIC = '#9ce6ec',
  C_SILT = '#7cc2ca',
  C_RIM = '#a6e5ec'
const C_SPEC = '#e0fcff',
  C_SHADE = '#051b26',
  C_WARM = '#dca262',
  C_GLASS = '#c6eeef'
const TIERS = [
  [0.78, 0.052, 0.046, 0.0, 0.14, 1.8, 0.36, 0.34, 0.14, 4.4],
  [0.62, 0.025, 0.026, 0.06, 0.46, 2.25, 0.25, 0.18, 0.11, 3.5],
  [0.52, 0.012, 0.013, 0.14, 0.72, 2.3, 0.16, 0.08, 0.08, 2.7],
] as const

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v)
const wrap01 = (v: number): number => ((v % 1) + 1) % 1
const hashSeed = (s: number): number =>
  Number.isFinite(s) ? (s | 0) ^ Math.floor((s % 1) * 0x100000) : 0x517cc1b7
function makeRng(seed: number) {
  return randomSource(Math.imul(hashSeed(seed), 0x85ebca6b) ^ 0x9e3779b9)
}
function shaftLight(nx: number, ny: number, t: number): number {
  const sx = (nx - 0.5) / (1 + ny * 0.24) + 0.5 + Math.sin(t * 0.23 + ny * 2.1) * 0.008
  const col = 0.5 + 0.5 * Math.cos((sx - 0.14) * PI * 7.8)
  return (0.24 + 0.76 * col * col * (0.72 + 0.28 * Math.cos((sx - 0.5) * PI * 1.1))) * (1.05 - ny * 0.43)
}
function arc(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot: number,
  a0: number,
  a1: number,
  col: string,
  lw: number,
  a: number,
): void {
  c.strokeStyle = col
  c.lineWidth = lw
  c.globalAlpha = a
  c.beginPath()
  c.ellipse(x, y, rx, ry, rot, a0, a1)
  c.stroke()
}
function dot(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  col: string,
  a: number,
): void {
  c.fillStyle = col
  c.globalAlpha = a
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fill()
}
function drawBubble(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  tilt: number,
  stretch: number,
  alpha: number,
  nx: number,
): void {
  const a = clamp(alpha, 0, 1)
  if (r < 0.55 || a < 0.015) return
  if (r < 1.75) {
    dot(c, x, y + r * 0.3, r * 0.9, C_SHADE, a * 0.36)
    dot(c, x - r * 0.16, y - r * 0.22, r * 0.58, C_SPEC, a * 0.82)
    return
  }
  const rx = r * (1 + stretch),
    ry = Math.max(0.5, r * (1 - stretch * 0.82))
  const edge = Math.min(nx, 1 - nx),
    warm = edge < 0.16 ? (0.16 - edge) / 0.16 : 0
  if (r >= 3.2) {
    c.fillStyle = C_SHADE
    c.globalAlpha = a * 0.085
    c.beginPath()
    c.ellipse(x, y, rx * 0.95, ry * 0.95, tilt, 0, TAU)
    c.fill()
  }
  arc(
    c,
    x,
    y + r * 0.07,
    rx * 0.93,
    ry * 0.91,
    tilt,
    0.16 * PI,
    0.84 * PI,
    C_SHADE,
    Math.max(0.9, r * 0.24),
    a * 0.46,
  )
  arc(c, x, y, rx, ry, tilt, -0.84 * PI, -0.16 * PI, C_RIM, Math.max(0.75, r * 0.13), a * 0.54)
  arc(
    c,
    x - r * 0.08,
    y - r * 0.07,
    rx * 0.72,
    ry * 0.67,
    tilt,
    -0.74 * PI,
    -0.35 * PI,
    C_SPEC,
    Math.max(0.85, r * 0.2),
    a * 0.9,
  )
  if (r >= 3.4)
    arc(
      c,
      x,
      y,
      rx * 0.78,
      ry * 0.76,
      tilt,
      0.22 * PI,
      0.48 * PI,
      C_RIM,
      Math.max(0.65, r * 0.11),
      a * 0.2,
    )
  if (warm > 0.04)
    arc(
      c,
      x,
      y,
      rx * 0.86,
      ry * 0.84,
      tilt,
      nx < 0.5 ? 0.66 * PI : -0.12 * PI,
      (nx < 0.5 ? 1.1 : 0.32) * PI,
      C_WARM,
      Math.max(0.7, r * 0.14),
      a * warm * 0.42,
    )
}
function makePlume(r: () => number) {
  return Array.from({ length: 24 }, (_, i) => {
    const [sp, r0, r1, d0, d1, l0, vt, vb, wa, wf] = TIERS[i < 5 ? 0 : i < 14 ? 1 : 2],
      ox = (r() - 0.5) * sp
    return {
      ox,
      oy: (r() - 0.5) * 0.22,
      r: r0 + r() * r1,
      dly: d0 + r() * d1,
      life: l0 + r() * 0.95,
      vt: vt + r() * 0.12,
      vb: vb + r() * 0.16,
      vl: ox * (0.9 + r() * 0.85) + (r() - 0.5) * 0.25,
      wAmp: wa * (0.6 + r() * 0.8),
      wFrq: wf + r() * 1.8,
      ph: r() * TAU,
    }
  })
}
type Surge = { x: number; y: number; sz: number; t0: number; dots: ReturnType<typeof makePlume> }

export function createBrine(seed: number): BrineOverlay {
  const baseSeed = hashSeed(seed),
    rng = makeRng(seed)
  const ribbons = Array.from({ length: 7 }, (_, i) => ({
    x: i < 5 ? 0.03 + i * 0.17 + rng() * 0.08 : i === 5 ? 0.02 + rng() * 0.08 : 0.72 + rng() * 0.09,
    y: i < 5 ? 0.05 + rng() * 0.34 : 0.44 + rng() * 0.22,
    len: 0.16 + rng() * 0.15,
    slope: (rng() - 0.5) * 0.14,
    amp: 0.015 + rng() * 0.017,
    spd: 0.42 + rng() * 0.34,
    ph: rng() * TAU,
    a: 0.038 + rng() * 0.036,
  }))
  const motes = Array.from({ length: 54 }, (_, i) => {
    const z = i < 24 ? 0.16 + rng() * 0.29 : i < 44 ? 0.45 + rng() * 0.29 : 0.74 + rng() * 0.22
    return {
      x: rng(),
      y: rng(),
      z,
      sz: 0.75 + z * 1.85 + rng() * 0.55,
      el: 0.35 + rng() * 0.95,
      vx: (0.002 + z * 0.0045) * (rng() < 0.85 ? 1 : -0.6),
      vy: (rng() - 0.58) * (0.008 + z * 0.007),
      ph: rng() * TAU,
    }
  })
  const seep = Array.from({ length: 15 }, (_, i) => {
    const z = 0.45 + rng() * 0.51
    return {
      x: i < 9 ? (i % 2 ? 0.8 : 0.03) + rng() * 0.17 : 0.2 + rng() * 0.6,
      z,
      r: 1.3 + z * z * 4.1 + rng() * 0.7,
      per: 10 + rng() * 12,
      ph: rng(),
      amp: 0.005 + rng() * 0.01,
      frq: 0.9 + rng() * 1.1,
    }
  })
  const glass = Array.from({ length: 26 }, (_, i) => {
    let x = rng(),
      y = rng()
    if (x > 0.16 && x < 0.84 && y > 0.22 && y < 0.74) {
      if (rng() < 0.55) y = rng() < 0.65 ? rng() * 0.19 : 0.78 + rng() * 0.2
      else x = rng() < 0.5 ? rng() * 0.14 : 0.86 + rng() * 0.14
    }
    return {
      x,
      y,
      len: i < 16 ? 10 + rng() * 24 : 0,
      ang: (rng() - 0.5) * 1.4 + (x < 0.5 ? 0.26 : -0.26),
      bend: i < 16 ? (rng() - 0.5) * 5.2 : 0.65 + rng() * 0.65,
      ph: rng() * TAU,
      warm: (x < 0.13 || x > 0.87) && y > 0.52 && rng() < 0.6,
    }
  })
  const surges: Surge[] = []
  let surgeSeq = 0
  const prune = (now: number): void => {
    let w = 0
    for (let i = 0; i < surges.length; i++) if (now - surges[i].t0 <= SURGE_LIFE) surges[w++] = surges[i]
    surges.length = w
  }

  function surge(x: number, y: number, size: number, time: number): void {
    if (!Number.isFinite(time)) return
    prune(time)
    if (surges.length >= MAX_SURGES) surges.shift()
    const cx = clamp(Number.isFinite(x) ? x : 0.5, 0, 1),
      cy = clamp(Number.isFinite(y) ? y : 0.5, 0, 1)
    const sz = clamp(Number.isFinite(size) ? size : 0.05, 0.015, 0.22)
    const r = makeRng(
      baseSeed ^
        Math.imul(++surgeSeq, 0x9e3779b1) ^
        Math.imul((cx * 4096) | 0, 0x85ebca6b) ^
        ((cy * 4096) | 0),
    )
    surges.push({ x: cx, y: cy, sz, t0: time, dots: makePlume(r) })
  }

  function paint(c: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    if (
      width <= 0 ||
      height <= 0 ||
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      !Number.isFinite(time)
    )
      return
    prune(time)
    const scale = height / 350
    c.save()
    try {
      c.beginPath()
      c.rect(0, 0, width, height)
      c.clip()
      c.lineCap = 'round'
      c.lineJoin = 'round'
      // 1. Slow underwater caustic filaments (overhead refraction, no gradients)
      c.globalCompositeOperation = 'lighter'
      c.strokeStyle = C_CAUSTIC
      for (const rb of ribbons) {
        const drift = Math.sin(time * rb.spd * 0.35 + rb.ph) * 0.028,
          x0 = (rb.x + drift) * width,
          y0 = rb.y * height,
          span = rb.len * width
        const baseA =
          rb.a *
          (0.45 + 0.55 * shaftLight(rb.x + drift + rb.len * 0.5, rb.y, time)) *
          (0.78 + 0.22 * Math.sin(time * rb.spd * 0.7 + rb.ph))
        let px = x0,
          py = y0 + Math.sin(time * rb.spd + rb.ph) * rb.amp * height
        c.beginPath()
        c.moveTo(px, py)
        for (let k = 1; k <= 4; k++) {
          const u = k * 0.25,
            nx = x0 + span * u,
            lag = time * rb.spd + rb.ph - k * 0.74,
            ny =
              y0 +
              rb.slope * span * u +
              (Math.sin(lag) + Math.sin(lag * 1.63 + rb.ph) * 0.35) * rb.amp * height
          if (k === 1) c.lineTo((px + nx) * 0.5, (py + ny) * 0.5)
          else c.quadraticCurveTo(px, py, k < 4 ? (px + nx) * 0.5 : nx, k < 4 ? (py + ny) * 0.5 : ny)
          px = nx
          py = ny
        }
        c.lineWidth = 3.8 * scale
        c.globalAlpha = baseA * 0.28
        c.stroke()
        c.lineWidth = 1.15 * scale
        c.globalAlpha = baseA
        c.stroke()
      }
      c.globalCompositeOperation = 'source-over'
      // 2. Depth-lagged brine silt motes & surge wake coupling
      for (const m of motes) {
        const lag = m.z * 1.55
        let nx = wrap01(
          m.x +
            time * m.vx +
            (Math.sin(time * 0.27 - lag) * 0.011 + Math.sin(time * 0.61 - lag * 1.45 + m.ph) * 0.004) *
              (0.42 + m.z * 0.85),
        )
        let ny = wrap01(
          m.y + time * m.vy + Math.cos(time * 0.34 - lag * 0.9 + m.ph) * 0.016 * (0.38 + m.z * 0.72),
        )
        for (const s of surges) {
          const dt = time - s.t0,
            dx = nx - s.x,
            dy = ny - (s.y - dt * 0.26)
          if (dt >= 0 && dt <= 2.6 && Math.abs(dx) < s.sz * 1.9 && Math.abs(dy) < 0.28) {
            const p =
              Math.exp(-((dx / (s.sz * 1.15)) ** 2 + (dy / 0.16) ** 2) * 1.4) *
              Math.min(1, dt * 4) *
              (1 - dt / 2.6) *
              (0.35 + m.z * 0.65)
            nx += (dx >= 0 ? 1 : -1) * p * s.sz * 0.38
            ny -= p * 0.045
          }
        }
        const fade = Math.min(1, nx * 16, (1 - nx) * 16, ny * 12, (1 - ny) * 12)
        if (fade <= 0.02) continue
        const px = nx * width,
          py = ny * height,
          a = (0.045 + m.z * 0.15) * shaftLight(nx, ny, time) * fade
        if (m.z >= 0.74) {
          const r = m.sz * scale
          dot(c, px, py, r * 1.45, C_RIM, a * 0.34)
          dot(c, px - r * 0.18, py - r * 0.18, r * 0.58, C_RIM, a * 0.82)
        } else {
          const ang = m.ph + Math.sin(time * 0.42 + m.ph - lag) * 0.45,
            h = m.sz * (0.85 + m.el) * scale,
            dx = Math.cos(ang) * h,
            dy = Math.sin(ang) * h
          c.strokeStyle = C_SILT
          c.lineWidth = Math.max(0.65, m.sz * 0.58 * scale)
          c.globalAlpha = a
          c.beginPath()
          c.moveTo(px - dx, py - dy)
          c.lineTo(px + dx, py + dy)
          c.stroke()
        }
      }
      // 3. Ambient rising seepage bubbles
      for (const b of seep) {
        const ny = 1.07 - wrap01(time / b.per + b.ph) * 1.14,
          fade = Math.min(1, (1.05 - ny) * 8, (ny + 0.04) * 8),
          py = ny * height,
          r = b.r * scale
        if (fade <= 0.01 || py < -r - 4 || py > height + r + 4) continue
        const wAng = time * b.frq + b.ph * 17 - b.z * 1.1,
          nx = b.x + Math.sin(wAng) * b.amp + Math.sin(wAng * 1.63 + b.ph * 9) * b.amp * 0.34
        const tilt = clamp(
          Math.atan2(Math.cos(wAng) * b.frq * b.amp * width, (1.14 / b.per) * height) * 0.5,
          -0.32,
          0.32,
        )
        drawBubble(
          c,
          nx * width,
          py,
          r,
          tilt,
          0.07 + Math.sin(wAng * 2 - 0.7) * 0.055,
          (0.32 + b.z * 0.42) * (0.52 + 0.48 * shaftLight(nx, clamp(ny, 0, 1), time)) * fade,
          nx,
        )
      }
      // 4. Pod-release surge plumes (max 7 concurrent, closed-form drag + follow-through)
      for (const s of surges) {
        const dt = time - s.t0
        if (dt < 0) continue
        const podPx = s.sz * width,
          sx = s.x * width,
          sy = s.y * height
        if (dt < 0.48) {
          const p = dt / 0.48,
            rad = podPx * (0.24 + p * 0.44)
          arc(
            c,
            sx,
            sy - p * podPx * 0.18,
            rad,
            rad * 0.46,
            0,
            -0.82 * PI,
            -0.18 * PI,
            C_RIM,
            Math.max(0.8, 1.3 * scale * (1 - p * 0.5)),
            (1 - p) * (1 - p) * 0.2,
          )
        }
        for (const d of s.dots) {
          const tau = dt - d.dly
          if (tau < 0 || tau > d.life) continue
          const eV = Math.exp(-4.6 * tau),
            eL = Math.exp(-3.4 * tau),
            wAng = tau * d.wFrq + d.ph,
            wR = Math.min(1, tau * 1.5)
          const px = sx + (d.ox + (d.vl / 3.4) * (1 - eL) + Math.sin(wAng) * d.wAmp * wR) * podPx,
            py = sy + d.oy * podPx * 0.5 - (d.vt * tau + (d.vb / 4.6) * (1 - eV)) * height
          const r = Math.min(d.r * podPx, 9.5 * scale) * Math.min(1, 0.55 + tau * 6)
          if (py < -r || py > height + r + 4) continue
          const vx = (d.vl * eL + Math.cos(wAng) * d.wFrq * d.wAmp * wR) * podPx,
            vy = (d.vt + d.vb * eV) * height
          const env =
              Math.min(1, tau * 14) *
              Math.min(1, (1 - tau / d.life) * 2.8) *
              Math.min(1, (py + r) / (26 * scale)),
            nx = clamp(px / width, 0, 1)
          drawBubble(
            c,
            px,
            py,
            r,
            clamp(Math.atan2(vx, vy) * 0.42, -0.35, 0.35),
            0.08 + Math.sin(wAng * 2 - 0.6) * 0.065,
            (0.48 + 0.44 * shaftLight(nx, clamp(py / height, 0, 1), time)) * env,
            nx,
          )
        }
      }
      // 5. Camera-locked viewport glass micro-scratches & perimeter specks
      c.lineWidth = Math.max(0.65, 0.75 * scale)
      for (const g of glass) {
        const x0 = g.x * width,
          y0 = g.y * height,
          col = g.warm ? C_WARM : C_GLASS
        if (g.len === 0) {
          dot(c, x0, y0, g.bend * scale, col, 0.045 + (g.ph / TAU) * 0.05)
          continue
        }
        const w = Math.max(0, Math.sin(time * 0.52 + g.x * 7.2 - g.y * 4.1 + g.ph)),
          l = g.len * scale,
          bd = g.bend * scale,
          ca = Math.cos(g.ang),
          sa = Math.sin(g.ang),
          dx = ca * l,
          dy = sa * l
        c.strokeStyle = col
        c.globalAlpha = 0.024 + w * w * w * 0.062
        c.beginPath()
        c.moveTo(x0, y0)
        c.quadraticCurveTo(x0 + dx * 0.5 - sa * bd, y0 + dy * 0.5 + ca * bd, x0 + dx, y0 + dy)
        c.stroke()
      }
    } finally {
      c.restore()
    }
  }
  return {
    paint,
    surge,
    reset: () => {
      surges.length = 0
      surgeSeq = 0
    },
  }
}
