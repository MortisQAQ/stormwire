import { clamp } from './optics.ts'

type Context = CanvasRenderingContext2D
// Relative to the inside of the port. Keep all streaks off the paper, with
// warm reflections facing the two work lamps. Each third bead slips per gate.
const beads = [
  // x      y     radius  lens height    lag
  [0.094, 0.456, 0.0125, 1.65, 0],
  [0.144, 0.336, 0.009, 1.23, 0.12],
  [0.222, 0.114, 0.014, 1.48, 0.085],
  [0.253, 0.153, 0.006, 1.1, 0.22],
  [0.333, 0.727, 0.0095, 1.27, 0.1],
  [0.627, 0.078, 0.008, 1.48, 0.12],
  [0.738, 0.223, 0.0132, 1.24, 0.036],
  [0.78, 0.742, 0.0082, 1.12, 0.17],
  [0.882, 0.326, 0.015, 1.59, 0],
  [0.898, 0.279, 0.006, 1.21, 0.2],
  [0.956, 0.509, 0.011, 1.34, 0.073],
] as const

export function windowGlass() {
  let impulse = -10,
    release = -10,
    gate = 0
  return {
    reset() {
      impulse = release = -10
      gate = 0
    },
    strike(t: number) {
      impulse = t
    },
    vent(t: number) {
      release = t
      gate++
    },
    paint(c: Context, w: number, h: number, t: number, still: boolean) {
      const tap = still ? 0 : Math.exp(-17 * Math.abs(t - impulse)) * Math.cos((t - impulse) * 70)
      const dt = still ? 9 : Math.max(0, t - release)
      c.save()
      c.lineCap = 'round'
      for (const [i, [x0, y0, rad, scale, lag]] of beads.entries()) {
        const u = dt - lag
        const pulse = u < 0 ? 0 : Math.cos(u * 44) * Math.exp(-u * 6.2)
        const moving = gate > 0 && (i + gate) % 3 === 0
        const run = moving ? clamp((u - 0.12) * 0.9) : 0
        const r = Math.max(1.2, Math.min(6, h * rad))
        const slide = run * run * h * 1.12
        const wiggle = run > 0 ? 0.8 * Math.sin(run * 14 + i) * r : 0
        const origin = h * y0
        const x = x0 * w + wiggle + r * (pulse * 0.5 + tap * 0.12)
        const y = origin + slide + r * (pulse * 0.31 + tap * 0.08)
        const ry = r * (scale + run * 0.58 + 0.1 * pulse)
        if (slide > ry && u < 4) {
          c.beginPath()
          c.moveTo(x0 * w, origin)
          c.quadraticCurveTo(x0 * w + r * Math.sin(i + run * 3), origin + slide * 0.7, x, y - ry)
          c.lineWidth = r * 0.9
          c.strokeStyle = 'rgba(157,211,218,' + 0.105 * clamp((4 - u) * 0.42) + ')'
          c.stroke()
        }
        const fade = run === 1 ? clamp((u - 1.45) * 0.39) : 1
        const px = run === 1 ? x0 * w : x
        const py = run === 1 ? origin : y
        const tall = run === 1 ? r * scale : ry
        if (fade <= 0.01 || py - tall > h) continue
        // A bead has an inverted image of the ceiling light at the bottom,
        // a small surface highlight on top and a dark upper meniscus.
        c.globalAlpha = fade
        const lens = c.createLinearGradient(px, py - tall, px, py + tall)
        lens.addColorStop(0, 'rgba(2,13,19,.54)')
        lens.addColorStop(0.54, 'rgba(2,18,26,.17)')
        lens.addColorStop(
          0.91,
          x0 < 0.15 || x0 > 0.84 ? 'rgba(255,185,100,.48)' : 'rgba(162,231,244,.56)',
        )
        lens.addColorStop(1, 'rgba(2,22,27,.58)')
        c.fillStyle = lens
        c.beginPath()
        c.ellipse(px, py, r, tall, 0, 0, Math.PI * 2)
        c.fill()
        c.lineWidth = 0.66
        c.strokeStyle = 'rgba(1,9,12,.34)'
        c.stroke()
        c.strokeStyle = 'rgba(229,253,255,.65)'
        c.lineWidth = Math.max(0.9, 0.26 * r)
        c.beginPath()
        c.ellipse(px, py, 0.72 * r, tall * 0.74, 0, -2.52, -1.64)
        c.stroke()
      }
      c.restore()
    },
  }
}
