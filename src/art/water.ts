import { glow } from './light.ts'
import { surface, clearAt } from './ascent.ts'
import dawnUrl from '../../assets/dawn.webp'
import { windowGlass } from './glass.ts'
import atlasUrl from '../../assets/bells.webp'
import { createBrine } from './brine.ts'
import { clamp } from './optics.ts'
import type { Pose } from './line.ts'

type Context = CanvasRenderingContext2D

/** Light through the far grate. The steel and the glass stay perfectly still. */
function lightShafts(c: Context, w: number, h: number, t: number) {
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 8; i++) {
    const k = i * 0.87
    const x = w * (0.35 + i * 0.043 + Math.sin(t * 0.21 + k) * 0.007)
    const a = (i - 3.5) * 0.104 + 0.042 * Math.sin(k + t * 0.29)
    c.save()
    c.translate(x, h * 0.035)
    c.transform(1, 0, a, 1, 0, 0)
    const r = w * (0.016 + 0.012 * Math.cos(k + 0.6))
    const light = c.createLinearGradient(-r, 0, r, 0)
    light.addColorStop(0, 'rgba(76,200,221,0)')
    light.addColorStop(0.5, 'rgba(100,215,234,' + (0.047 + 0.024 * Math.sin(t * 0.63 + k)) + ')')
    light.addColorStop(1, 'rgba(87,173,198,0)')
    c.fillStyle = light
    c.fillRect(-r, 0, r * 2, h)
    c.restore()
  }
  c.restore()
}

function tether(c: Context, p: Pose, t: number, h: number, night: boolean) {
  const { x, y, depth, size: s, dropped: age } = p
  const pull = clamp(age * 2.6)
  if (pull === 1) return
  const endX = x + s * (p.roll * 0.68 + Math.sin(t * 13) * pull * 0.18)
  const endY = y - 0.64 * s - h * pull ** 1.4
  const top = x + s * Math.sin(p.slot * 11.2) * 0.13
  c.save()
  c.globalAlpha = Math.min(1, 0.72 + depth * 0.28)
  c.lineCap = 'round'
  if (night && s > 28) {
    // Bridle from the hauling line to the two lugs on the bell.
    const apex = endY - s * 0.25
    c.strokeStyle = '#030e10'
    c.lineWidth = Math.max(1, s * 0.028)
    c.beginPath()
    c.moveTo(endX - s * 0.195, endY + s * 0.084)
    c.lineTo(endX, apex)
    c.lineTo(endX + s * 0.195, endY + s * 0.084)
    c.stroke()
    c.fillStyle = '#132023'
    c.beginPath()
    c.arc(endX, apex, s * 0.045, 0, 2 * Math.PI)
    c.fill()
  }
  for (const offset of [-0.014, 0.014]) {
    c.beginPath()
    c.moveTo(top + s * offset, -3)
    c.lineTo(endX + s * offset, endY)
    c.lineWidth = Math.max(1, s * (night ? 0.042 : 0.025))
    c.strokeStyle = night ? '#020b0d' : '#06131a'
    c.stroke()
    c.lineWidth = Math.max(0.32, s * 0.005)
    c.strokeStyle = night ? '#273536' : '#657b79'
    c.stroke()
  }
  // A loose conductor hangs beside the main cable. It follows the winch a little later.
  const d = p.slot % 2 ? -1 : 1
  const bend = d * (0.215 + 0.025 * Math.sin(t * 0.67 + p.slot)) * s
  c.lineWidth = Math.max(0.85, s * 0.016)
  c.strokeStyle = '#0b191e'
  c.beginPath()
  c.moveTo(top - 0.09 * s * d, -17)
  c.bezierCurveTo(top - 0.15 * s * d, endY * 0.3, endX - bend, endY + s * 0.14, endX, endY)
  c.stroke()
  c.fillStyle = '#604432'
  c.fillRect(endX - 0.046 * s, endY - 0.128 * s, 0.092 * s, 0.095 * s)
  c.restore()
}

function reflection(c: Context, p: Pose) {
  if (!p.visible || p.dropped >= 0) return
  const { x, y, size: s, depth: d } = p
  c.save()
  c.translate(x, y)
  c.rotate(-p.roll)
  c.globalCompositeOperation = 'lighter'
  const xPort = Math.sin(p.yaw) * s * 0.44
  const tint = p.warning ? '255,61,8' : '254,138,39'
  const lamp = p.warning ? '255,38,8' : '224,206,136'
  glow(c, xPort, 0, s * 0.45, tint, (0.12 + 0.08 * p.pulse) * d)
  glow(c, s * 0.258, -s * 0.472, s * 0.17, lamp, (0.33 + 0.26 * p.pulse) * d)
  glow(c, 0, s * 0.635, s * 0.22, tint, 0.38 * d)
  const fill = c.createLinearGradient(0, s * 0.626, 0, s * 1.4)
  fill.addColorStop(0, 'rgba(' + tint + ',' + d * 0.32 + ')')
  fill.addColorStop(1, 'rgba(255,175,77,0)')
  c.fillStyle = fill
  c.beginPath()
  c.moveTo(-s * 0.09, s * 0.63)
  c.lineTo(-s * 0.25, s * 1.4)
  c.lineTo(s * 0.25, s * 1.4)
  c.lineTo(s * 0.09, s * 0.63)
  c.fill()
  if (p.rival) {
    // Reflect the same triangular tracking mark as the paper. Only one lamp moves.
    c.globalAlpha = 0.96
    c.fillStyle = '#ffd38e'
    c.strokeStyle = '#371908'
    c.lineWidth = 1.6
    c.beginPath()
    const a = Math.max(4, Math.min(7, s * 0.1))
    c.moveTo(-a, s * 0.77 + a)
    c.lineTo(0, s * 0.77)
    c.lineTo(a, s * 0.77 + a)
    c.closePath()
    c.stroke()
    c.fill()
  }
  c.restore()
}

export function ocean(behind: Context, front: Context, ready: () => void) {
  const water = createBrine(1428)
  const glass = windowGlass()
  const dawn = new Image()
  dawn.onload = ready
  dawn.src = dawnUrl
  const atlas = new Image()
  atlas.onload = ready
  atlas.src = atlasUrl
  const seen = new Set<number>()
  return {
    reset() {
      seen.clear()
      water.reset()
      glass.reset()
    },
    strike: glass.strike,
    vent(t: number, surfacing: boolean) {
      glass.vent(t)
      if (!surfacing) return
      // Compressed air escapes around the player's port as the ballast clears.
      for (const x of [0.16, 0.84, 0.305, 0.695])
        water.surge(x, 0.94, 0.118, t + Math.abs(x - 0.5) * 1.02)
    },
    draw(
      t: number,
      poses: Pose[],
      w: number,
      h: number,
      software: boolean,
      still: boolean,
      rise: number,
      night = false,
    ) {
      if (rise >= clearAt && dawn.naturalWidth) {
        surface(front, dawn, w, h, rise)
        glass.paint(front, w, h, t, still)
        return true
      }
      behind.clearRect(0, 0, w, h)
      front.clearRect(0, 0, w, h)
      lightShafts(behind, w, h, t)
      for (const p of poses) {
        tether(behind, p, t, h, night)
        if (!p.visible) continue
        const { size: s, x, y, dropped: age } = p
        if (software && atlas.naturalWidth) {
          behind.save()
          behind.translate(x, y)
          behind.rotate(-p.roll)
          const row = age >= 0 ? 2 : p.warning ? 1 : 0
          behind.drawImage(
            atlas,
            p.slot * 192,
            row * 256,
            192,
            256,
            -s * 0.6,
            -s * 0.8,
            s * 1.2,
            s * 1.6,
          )
          behind.restore()
        }
        if (age >= 0 && !seen.has(p.slot)) {
          seen.add(p.slot)
          if (!still) water.surge(x / w, (y - 0.42 * s) / h, s / w, t)
        }
        if (age >= 0 && age < 0.36) {
          const pulse = (1 - age / 0.36) ** 2
          glow(front, x, y - 0.43 * s, s * 0.84, '255,67,9', pulse * 0.64)
          glow(front, x, y - 0.65 * s, s * 0.35, '203,251,255', pulse * 0.91)
        }
        reflection(front, p)
      }
      water.paint(front, w, h, t)
      if (rise > 0 && dawn.naturalWidth) surface(front, dawn, w, h, rise)
      glass.paint(front, w, h, t, still)
      return false
    },
  }
}
