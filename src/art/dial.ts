import { glow } from './light.ts'
import plan from './plan.json'

type Context = CanvasRenderingContext2D
const { gauge, tubes } = plan

/** The cabinet has a printed WPM scale. Slip a second unit plate under
 * the needle and the original glass for Chinese dispatches. */
export function hanziPlate(c: Context) {
  c.save()
  c.translate(gauge.x - 2, gauge.y + 45)
  const brass = c.createLinearGradient(0, -11, 0, 11)
  brass.addColorStop(0, '#9c7346')
  brass.addColorStop(0.16, '#ebcf94')
  brass.addColorStop(1, '#bb915b')
  c.fillStyle = brass
  c.strokeStyle = '#634525'
  c.beginPath()
  c.roundRect(-30, -11, 60, 22, 3)
  c.fill()
  c.stroke()
  c.fillStyle = '#3f2a19'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = '700 14px "Songti SC", SimSun, serif'
  c.fillText('字/分', 0, 1)
  for (const x of [-25, 25]) {
    c.beginPath()
    c.arc(x, 0, 1.4, 0, 2 * Math.PI)
    c.fill()
  }
  c.restore()
}

// Cage lamp and cold grating reflected in the curved cover, above the hand.
const grating = new Path2D(
  'M-88 -23 Q-87 -36 -80 -44 L-74 -41 L-80 -21 Z M-79 -46 Q-72 -58 -63 -64 L-60 -60 L-73 -43 Z M-78 -20 L-72 -40 L-63 -36 L-68 -18 Z M-71 -43 L-58 -59 L-52 -53 L-62 -38 Z',
)
const glints = new Path2D(
  'M-34 -81 Q-4 -93 29 -84 L33 -80 Q-2 -86 -28 -78 Z M36 -82 Q61 -74 71 -58 L63 -58 L42 -73 Z',
)

export function watchGlass(c: Context) {
  c.save()
  c.translate(gauge.x - 2, gauge.y)
  c.beginPath()
  c.arc(0, 0, gauge.r, 0, Math.PI * 2)
  c.clip()
  const rim = c.createRadialGradient(1, 3, 53, 0, 0, 96)
  rim.addColorStop(0, '#411d0100')
  rim.addColorStop(0.76, '#3e210321')
  rim.addColorStop(1, '#120e0387')
  c.fillStyle = rim
  c.fillRect(-98, -98, 196, 196)
  c.globalCompositeOperation = 'screen'
  const sky = c.createLinearGradient(0, -97, 7, -20)
  sky.addColorStop(0, '#9deaff45')
  sky.addColorStop(1, '#fff4cb00')
  c.fillStyle = sky
  c.fillRect(-98, -98, 196, 86)
  c.beginPath()
  c.arc(0, 0, 92, 3.02, 4.66)
  c.strokeStyle = '#ffeecc9c'
  c.lineWidth = 1.15
  c.stroke()
  c.fillStyle = '#fff6db82'
  c.fill(grating)
  c.fillStyle = '#edffff42'
  c.fill(glints)
  c.restore()
}

// One bent wire per digit. Dormant cathodes sit behind the illuminated one.
const wires = [
  'M0 -27 C-22 -27 -22 27 0 27 C22 27 22 -27 0 -27 Z',
  'M-12 -14 L1 -27 L1 27',
  'M-15 -13 C-14 -34 17 -32 15 -12 C14 1 -10 10 -15 25 L16 25',
  'M-13 -25 H14 L-3 -4 C24 -6 20 35 -8 25 L-15 19',
  'M10 27 V-27 L-16 12 H17',
  'M15 -26 H-12 L-14 -2 C17 -19 26 20 6 26 Q-6 30 -15 18',
  'M10 -27 Q-18 -14 -15 10 C-14 36 16 30 15 11 C14 -5 -5 -11 -15 8',
  'M-16 -26 H16 Q-2 -3 -6 27',
  'M0 -2 C-28 -11 -10 -37 7 -25 C21 -15 6 -4 0 -2 C-27 6 -14 27 0 27 C18 27 23 6 0 -2',
  'M-10 27 Q18 14 15 -10 C14 -36 -16 -30 -15 -11 C-14 5 5 11 15 -8',
].map((path) => new Path2D(path))
const reflection = new Path2D(
  'M-22 -22 Q-22 -40 -10 -42 Q-16 -37 -17 -23 Z M-22 -20 L-18 -21 L-19 2 L-22 6 Z M-5 -43 Q7 -47 13 -41 L6 -40 L-6 -40 Z M21 3 L23 1 L22 24 L20 30 Z',
)

export function tubesDisplay(c: Context, remaining: number, ownPower: boolean) {
  c.save()
  const digits = String(remaining).padStart(2, '0')
  c.translate(tubes.x + 8, tubes.y - 4)
  const tone = ownPower ? '#ff8019' : '#ff3411'
  c.lineJoin = c.lineCap = 'round'
  for (let i = 0; i < 2; i++) {
    c.save()
    c.translate(i === 0 ? -34 : 34, 0)
    c.globalCompositeOperation = 'lighter'
    c.strokeStyle = '#c76f3038'
    c.lineWidth = 0.9
    for (const idle of [3, 4, 6, 8]) c.stroke(wires[idle])
    const digit = wires[Number(digits[i])]
    c.lineWidth = 3.8
    c.strokeStyle = tone
    c.shadowBlur = 13
    c.shadowColor = tone
    c.stroke(digit)
    c.lineWidth = 1.55
    c.strokeStyle = '#fffb9a'
    c.shadowBlur = 4
    c.stroke(digit)
    c.shadowBlur = 0
    glow(c, 0, 0, 64, '238,66,4', 0.27)
    c.strokeStyle = '#ffc87233'
    c.lineWidth = 0.65
    c.beginPath()
    for (let y = -32; y < 39; y += 6) {
      c.moveTo(-22, y)
      c.lineTo(22, y - 3)
    }
    c.stroke()
    c.fillStyle = '#eafaff62'
    c.fill(reflection)
    c.restore()
  }
  c.restore()
}
