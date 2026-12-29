import { glow } from './light.ts'

// The center of each real key top, measured on the aligned 1672 × 941 desk.
// Hit detection still belongs to the game. These coordinates affect light
// and travel only. Use the same pixels for the depressed face as at rest.
const rows = [
  ['qwertyuiop', 654, [571, 626, 680, 735, 792, 849, 906, 964, 1021, 1077]],
  ['asdfghjkl', 701, [585, 644, 702, 760, 818, 875, 933, 991, 1050]],
  ['zxcvbnm', 746, [610, 668, 726, 786, 846, 906, 967]],
  [' ', 790, [834]],
] as const
const basket = 'qazwsxedcrfvtgbyhnujmiklop'
type Stroke = { at: number; x: number; y: number; arm: number; wrong: boolean; impact?: number }
type Context = CanvasRenderingContext2D

function cap(c: Context, photo: HTMLImageElement, stroke: Stroke, depth: number) {
  const { x, y, wrong } = stroke
  const bar = stroke.arm < 0
  const w = bar ? 284 : 23
  const h = bar ? 10 : 12
  const travel = depth * (bar ? 7 : 9)
  c.save()
  c.translate(x, y)
  c.beginPath()
  if (bar) c.roundRect(-w, -h, w * 2, h * 2 + 12, 9)
  else c.ellipse(0, 3, w, h + 3, 0, 0, Math.PI * 2)
  c.fillStyle = '#080604'
  c.fill()
  c.translate(0, travel)
  c.beginPath()
  if (bar) c.roundRect(-w, -h, w * 2, h * 2 + 9, 9)
  else c.ellipse(0, 2, w, h + 2, 0, 0, Math.PI * 2)
  c.clip()
  c.drawImage(photo, x - w, y - h, w * 2, h * 2 + 10, -w, -h, w * 2, h * 2 + 10)
  const light = c.createLinearGradient(0, -h, 0, h)
  light.addColorStop(0, wrong ? '#ff2b1fcc' : '#ffca7b9e')
  light.addColorStop(1, wrong ? '#ab180631' : '#da7e201a')
  c.globalAlpha = depth
  c.fillStyle = light
  c.fill()
  c.restore()
}

/** A typebar swings out of the fan, strikes the ribbon, then springs back.
 * Project the distal end around a fixed pivot, never move the entire desk. */
function hammer(c: Context, arm: number, t: number) {
  const side = arm / 12.5 - 1
  const x = 834 + side * 99,
    y = 597 - side * side * 23
  const len = Math.hypot(x - 833, y - 486)
  const a = side * 0.69,
    b = Math.atan2(833 - x, y - 486)
  const dx = Math.sin(b) * t + Math.sin(a) * (1 - t)
  const dy = Math.cos(b) * t
  const z = Math.cos(a) * (1 - t)
  const length = len / Math.hypot(dx, dy, z)
  const scale = 820 / (820 - z * length)
  const ex = 833 + (x - 833 + length * dx) * scale
  const ey = 565 + (y - 565 - length * dy) * scale
  if (ey > y - 6) return
  const r = Math.hypot(ex - x, y - ey)
  c.save()
  c.beginPath()
  c.moveTo(600, 472)
  c.lineTo(1068, 472)
  c.lineTo(1068, 555)
  c.quadraticCurveTo(845, 646, 600, 555)
  c.clip()
  c.globalAlpha = Math.min(1, t * 4)
  c.translate(x, y)
  c.rotate(Math.atan2(ex - x, y - ey))
  c.fillStyle = 'rgba(6,4,1,.5)'
  c.fillRect(1.5, -r + 3, 7, r - 3)
  const steel = c.createLinearGradient(-3, 0, 3, 0)
  steel.addColorStop(0, '#271c11')
  steel.addColorStop(0.18, '#bb9768')
  steel.addColorStop(0.32, '#6b5644')
  steel.addColorStop(0.6, '#382e22')
  steel.addColorStop(1, '#0d0a08')
  c.fillStyle = steel
  c.fillRect(-3, -r, 6, r)
  c.fillStyle = '#22170f'
  c.fillRect(-6, -r - 5, 12, 19)
  c.fillStyle = '#ad8e66'
  c.fillRect(-5.5, -r - 4, 11, 1)
  c.fillRect(-5.5, -r - 4, 1, 17)
  c.fillStyle = '#897766'
  c.fillRect(-3, -r + 7, 5, 1.5)
  c.restore()
}

export function typewriter(c: Context, photo: HTMLImageElement) {
  const strokes: Stroke[] = []
  // Crop the canvas to the basket and keyboard. Keep the source-space
  // coordinates above independent of CSS pixels and device pixel ratio.
  c.setTransform(1.5, 0, 0, 1.5, -510 * 1.5, -470 * 1.5)
  let painted = false
  function clear() {
    if (painted) c.clearRect(510, 470, 680, 366)
    painted = false
  }
  return {
    reset() {
      strokes.length = 0
      clear()
    },
    press(key: string, wrong: boolean, time: number) {
      const letter = key.toLowerCase()
      // A confirmed character without a physical key code (e.g. handwriting)
      // moves the typebar but never pretends a particular Latin key was hit.
      if (/^[〇\u3400-\u4dbf\u4e00-\u9fff]/u.test(letter)) {
        strokes.push({ at: time, x: 0, y: 0, arm: 12, wrong })
        if (strokes.length > 3) strokes.shift()
        return
      }
      for (const [letters, y, centers] of rows) {
        const index = letters.indexOf(letter)
        if (index < 0) continue
        for (const old of strokes) old.at = Math.min(old.at, time - 0.054)
        strokes.push({ at: time, x: centers[index], y, arm: basket.indexOf(letter), wrong })
        if (strokes.length > 3) strokes.shift()
        return
      }
    },
    draw(time: number) {
      clear()
      if (!photo.naturalWidth) return
      for (let i = strokes.length - 1; i >= 0; i--) {
        const stroke = strokes[i]
        let ms = Math.max(0, (time - stroke.at) * 1000)
        if (ms >= 125) {
          strokes.splice(i, 1)
          continue
        }
        // A slow frame can skip the entire ribbon contact. Show that pose
        // once for the current letter without extending its release or
        // bringing older typebars back up during a burst of keystrokes.
        if (i === strokes.length - 1 && stroke.arm >= 0 && ms >= 35) {
          stroke.impact ??= time
          if (stroke.impact === time) ms = 35
        }
        painted = true
        const depth =
          ms < 25
            ? Math.sin(((ms / 25) * Math.PI) / 2)
            : ms < 49
              ? 1
              : Math.cos((((ms - 49) / 76) * Math.PI) / 2)
        if (stroke.x) {
          if (stroke.wrong) glow(c, stroke.x, stroke.y, 46, '252,45,12', 0.22 * depth)
          cap(c, photo, stroke, depth)
        }
        if (stroke.arm < 0 || ms >= 103) continue
        const lift =
          ms < 35 ? (ms / 35) ** 1.75 : ms < 48 ? 1 : Math.cos((((ms - 48) / 55) * Math.PI) / 2)
        hammer(c, stroke.arm, lift)
      }
    },
  }
}
