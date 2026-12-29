import { watchGlass, tubesDisplay, hanziPlate } from './dial.ts'
import chimeUrl from '../../assets/chime.webp'
import plan from './plan.json'
import guideUrl from '../../assets/guide.webp'
import wheelUrl from '../../assets/valve.webp'
import strokesUrl from '../../assets/plungers.webp'
import { glow } from './light.ts'
import { clamp } from './optics.ts'

type Context = CanvasRenderingContext2D
const { keys, lamps, gauge, lens } = plan
const positions = new Map<string, { x: number; y: number; w: number; h: number }>()
for (const [r, row] of keys.rows.entries()) {
  const projection = lens / (lens - row.z)
  for (const [i, label] of row.labels.entries()) {
    const x = r === 3 ? [-300, -235, 0, 235, 300][i] : (i - (row.labels.length - 1) / 2) * keys.pitch
    positions.set(label, {
      x: x * projection,
      y: row.y * projection,
      w: (label === ' ' ? 370 : 58) * projection,
      h: [42, 45, 49, 55][r],
    })
  }
}

function needle(c: Context, speed: number) {
  c.save()
  c.translate(gauge.x - 2, gauge.y)
  c.rotate(((gauge.start + clamp(speed / gauge.limit) * gauge.sweep) * Math.PI) / 180)
  c.fillStyle = '#5a1d0e'
  c.shadowColor = '#4b180b88'
  c.shadowBlur = 3
  c.shadowOffsetY = 3
  c.beginPath()
  c.moveTo(-4, 23)
  c.lineTo(-0.8, -84)
  c.lineTo(0.8, -84)
  c.lineTo(4, 23)
  c.fill()
  c.restore()
  c.fillStyle = '#211b13'
  c.beginPath()
  c.arc(gauge.x - 2, gauge.y, 8, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#b48146'
  c.beginPath()
  c.arc(gauge.x - 2, gauge.y, 4, 0, Math.PI * 2)
  c.fill()
}

function fuses(c: Context, errors: number, boost: number) {
  for (let i = 0; i < 3; i++) {
    const x = lamps.x + (1 - i) * lamps.spacing
    const on = i >= errors
    const tint = on ? '164,245,191' : '255,42,2'
    c.fillStyle = on ? '#bdf6c4' : '#ff5624'
    c.beginPath()
    c.arc(x, lamps.y, 6, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#fffcd7'
    c.beginPath()
    c.arc(x - 1, lamps.y - 1, 2.9, 0, Math.PI * 2)
    c.fill()
    glow(c, x, lamps.y, 19 + boost * 10, tint, 0.48)
  }
}

function strike(c: Context, reach: number, wrong: boolean, side: number) {
  if (!reach) return
  c.save()
  c.translate(0, 249)
  c.rotate((1 - reach) * side * 1.18)
  c.shadowColor = '#1c120abe'
  c.shadowBlur = 3
  c.shadowOffsetX = 2
  c.shadowOffsetY = 2
  c.fillStyle = '#45321f'
  c.fillRect(-3, -36 * reach, 6, 36 * reach)
  c.fillStyle = '#d9b676'
  c.fillRect(-2, -36 * reach, 2, 36 * reach)
  c.fillStyle = '#241d18'
  c.fillRect(-9, -41 * reach, 18, 10)
  c.fillStyle = wrong ? '#f24e13' : '#c4b498'
  c.fillRect(-7, -40 * reach, 14, 5)
  c.restore()
}

export function instruments(meters: Context, bed: Context, ready: () => void) {
  function preload(url: string) {
    const image = new Image()
    image.onload = ready
    image.src = url
    return image
  }
  const stages = preload(strokesUrl),
    guide = preload(guideUrl),
    wheel = preload(wheelUrl)
  const hammer = preload(chimeUrl)
  const { air, chime } = plan
  // Rest is part of the main station. The atlas starts at the first moving pose.
  function pose(image: HTMLImageElement, rect: typeof air, frame: number) {
    if (!image.naturalWidth || frame < 1 || frame >= rect.frames) return
    const h = image.naturalHeight / (rect.frames - 1)
    meters.drawImage(
      image,
      0,
      h * (frame - 1),
      image.naturalWidth,
      h,
      rect.x - rect.w / 2,
      rect.y - rect.h / 2,
      rect.w,
      rect.h,
    )
  }
  let ringAt = -1
  const down = new Map<string, { at: number; wrong: boolean }>()
  let last = -2,
    errors = 0,
    alive = 8,
    ownPower = true,
    chinese = false,
    wordSpeed = 0,
    reached = 0,
    arm = 0,
    dirty = true
  let rendered = 0,
    carriage = 0,
    target = 0,
    vent = -10,
    turning = false

  function reset() {
    errors = wordSpeed = reached = 0
    alive = 8
    ringAt = -1
    vent = -10
    turning = false
    target = carriage = 0
    last = -2
    ownPower = dirty = true
    down.clear()
    bed.clearRect(-480, 200, 960, 300)
  }
  function press(key: string, wrong: boolean, at: number) {
    const cap = key === 'enter' ? 'RET' : key.toUpperCase()
    if (!positions.has(cap)) return
    down.set(cap, { at, wrong })
    last = at
    arm = wrong ? -1 : 1
    dirty = true
  }
  function play(t: number, still: boolean, dt: number) {
    bed.clearRect(-480, 200, 960, 300)
    if (still) down.clear()
    for (const [code, hit] of down) {
      const age = t - hit.at
      if (age > 0.173) {
        down.delete(code)
        continue
      }
      const advance = clamp(age / 0.028)
      const amount = advance * (1 - clamp((age - 0.043) / 0.11) ** 0.68)
      if (!amount) continue
      const key = positions.get(code)!
      const frame = Math.min(keys.levels - 1, Math.round(amount * keys.levels) - 1)
      const { x, y, w, h } = key
      if (stages.naturalWidth && frame >= 0) {
        const a = stages.naturalWidth / keys.width,
          b = stages.naturalHeight / (keys.height * keys.levels)
        const left = x - w / 2,
          top = y - h * 0.48
        bed.drawImage(
          stages,
          (left + keys.width / 2) * a,
          (keys.height * frame + top - keys.top) * b,
          w * a,
          h * b,
          left,
          top,
          w,
          h,
        )
      }
      bed.save()
      bed.translate(x, y + 6 * amount)
      bed.scale(1, 0.73)
      bed.globalCompositeOperation = 'lighter'
      glow(bed, 0, 0, 45, hit.wrong ? '255,32,0' : '255,162,49', amount * 0.46)
      bed.restore()
    }
    const speed = target < carriage - 80 ? 31 : 54
    carriage = still ? 0 : target + (carriage - target) * Math.exp(-dt * speed)
    bed.save()
    bed.translate(carriage, 0)
    if (guide.naturalWidth) {
      const { w, h, y } = plan.guide
      bed.shadowColor = '#2d160cad'
      bed.shadowBlur = 3
      bed.shadowOffsetY = 2
      bed.drawImage(guide, -w / 2, y - h / 2, w, h)
    }
    const swing = still ? 0 : clamp((t - last) / 0.04) * (1 - clamp((t - last - 0.04) / 0.075))
    strike(bed, swing, arm < 0, arm)
    bed.restore()
  }
  return {
    reset,
    press,
    ring(t: number) {
      ringAt = t
      dirty = true
    },
    column(x: number) {
      if (x !== target) {
        target = x
        dirty = true
      }
    },
    release(t: number) {
      vent = t
      turning = true
      dirty = true
    },
    signal(speed: number, count: number, online: number, power: boolean, hanzi: boolean) {
      if (!power) speed = 0
      if (
        wordSpeed === speed &&
        count === errors &&
        online === alive &&
        ownPower === power &&
        chinese === hanzi
      )
        return
      wordSpeed = speed
      chinese = hanzi
      errors = count
      alive = online
      ownPower = power
      dirty = true
    },
    draw(t: number, still: boolean, force: boolean) {
      const age = t - last
      const dt = clamp(t - rendered)
      if (down.size || force || dirty || (!still && Math.abs(target - carriage) > 0.1))
        play(t, still, dt)
      if (
        !dirty &&
        !force &&
        !turning &&
        ringAt < 0 &&
        Math.abs(reached - wordSpeed) < 0.1 &&
        (still || age > 0.35) &&
        (still || Math.abs(carriage - target) < 0.1)
      )
        return
      const impulse = still ? 0 : Math.sin(age * 42) * Math.exp(-age * 14)
      reached = still ? wordSpeed : reached + (wordSpeed - reached) * (1 - Math.exp(-dt * 5.8))
      meters.clearRect(-810, -230, 1620, 520)
      if (ringAt >= 0) {
        const elapsed = t - ringAt
        if (still || elapsed > 0.205) ringAt = -1
        else {
          const travel = clamp(elapsed / 0.055) * Math.exp(-Math.max(0, elapsed - 0.062) * 16)
          pose(hammer, chime, Math.round(travel * (chime.frames - 1)))
        }
      }
      if (turning) {
        const dial = clamp((t - vent) / 0.63)
        turning = !still && dial < 1
        const frame = Math.floor((0.5 - 0.5 * Math.cos(dial * Math.PI)) * air.frames)
        if (turning) pose(wheel, air, frame)
      }
      if (chinese) hanziPlate(meters)
      needle(meters, reached + impulse * 4)
      watchGlass(meters)
      tubesDisplay(meters, alive, ownPower)
      fuses(meters, errors, Math.max(0, impulse))
      rendered = t
      dirty = false
    },
  }
}
