import { glow } from './light.ts'
import { clamp } from './optics.ts'

type Context = CanvasRenderingContext2D
export const clearAt = 2.18

// The world behind the waterline remains optically fixed. Only the near
// meniscus, scattered light and a wake of backlit droplets cross the port.
function swell(x: number, t: number) {
  return (
    0.058 * Math.sin(10 * x - 7 * t) +
    0.031 * Math.sin(22 * x + 9 * t) +
    0.016 * Math.cos(53 * x - 9 * t) +
    0.006 * Math.cos(157 * x + 28 * t)
  )
}

function crest(w: number, h: number, k: number, t: number) {
  const path = new Path2D()
  path.moveTo(-1, -2)
  const n = Math.ceil(w / 4)
  for (let i = 0; i <= n; i++) {
    const x = i / n
    path.lineTo(x * (w + 2) - 1, h * (k + swell(x, t)))
  }
  path.lineTo(w + 1, -2)
  path.closePath()
  return path
}

// The sun and the two lamps are fixed anchors on the dawn plate. In
// portrait favour the lifeboat when the sun would fall beyond the edge.
export function dawnFrame(w: number, h: number, aspect: number) {
  const width = Math.max(w, h * aspect),
    height = width / aspect
  const fx = 0.4 + 0.21 * clamp(w / h - 0.7)
  return { x: (w - width) * fx, y: (h - height) * 0.54, width, height }
}

export function surface(c: Context, dawn: HTMLImageElement, w: number, h: number, t: number) {
  const u = clamp((t - 0.87) / (clearAt - 0.87))
  const line = -0.15 + 1.31 * (u * u * (3 - 2 * u))
  const edge = u < 1 ? crest(w, h, line, t) : null
  if (edge) {
    // A short column of white water hides the last of the shaft as the
    // emergency pump blows the ballast. No full-screen flash.
    const mist = 0.97 * Math.sin(u * Math.PI) ** 0.8
    const wash = c.createLinearGradient(0, 0, 0, h)
    wash.addColorStop(0, 'rgba(240,255,243,' + mist + ')')
    wash.addColorStop(1, 'rgba(85,182,201,' + mist * 0.86 + ')')
    c.fillStyle = wash
    c.fillRect(0, 0, w, h)
    if (!u) return
  }
  const { x, y, width, height } = dawnFrame(w, h, dawn.naturalWidth / dawn.naturalHeight)
  c.save()
  if (edge) c.clip(edge)
  c.drawImage(dawn, x, y, width, height)
  c.globalCompositeOperation = 'lighter'
  for (const x0 of [0.3935, 0.448]) {
    const a = 0.21 + 0.18 * Math.max(0, Math.sin(t * 3.58) - 0.5)
    glow(c, x + x0 * width, y + 0.465 * height, width * 0.026, '255,173,54', a)
  }
  const sun = x + width * 0.794
  glow(c, sun, y + height * 0.501, width * 0.106, '255,161,66', 0.08 + 0.038 * Math.cos(t * 1.05))
  // Specular return narrows with distance toward the horizon.
  c.fillStyle = '#ffcf89'
  for (let i = 0; i < 88; i++) {
    const p = (i + 0.5) / 88
    const a = Math.max(0, Math.sin(5.2 * t + Math.sin(i * 0.84) * 20))
    const dx = (0.023 + 0.115 * p) * Math.sin(i * 8.567 + t * 0.23)
    const dy = 0.572 + 0.2 * p + 0.002 * Math.sin(4 * t + i)
    c.globalAlpha = 0.83 * a * a * a
    c.fillRect(sun + width * dx, y + dy * height, 2 + p * width * 0.007, 0.5 + p * 1.4)
  }
  c.restore()
  if (!edge) return
  c.save()
  c.lineJoin = 'round'
  c.lineWidth = Math.max(5, 0.044 * h)
  c.strokeStyle = 'rgba(15,79,101,.32)'
  c.stroke(edge)
  c.lineWidth = Math.max(1, 0.012 * h)
  c.strokeStyle = 'rgba(228,255,252,.76)'
  c.stroke(edge)
  c.fillStyle = '#eaffff'
  for (let i = 0; i < 90; i++) {
    const x = i / 90 + 0.01 * Math.sin(i * 6.17)
    const age = (u * 2.5 + i * 0.627) % 1
    const r = ((0.8 + 0.7 * Math.cos(i * 4.32)) * (1 - age) * h) / 135
    const dy = age * age * 0.21 - age * (0.23 + 0.12 * Math.sin(6.4 * i))
    c.globalAlpha = (1 - age) * 0.88
    c.beginPath()
    c.arc(w * x, h * (line + swell(x, t) + dy), r, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
}
