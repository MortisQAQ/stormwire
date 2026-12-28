import * as T from 'three'
import { randomSource } from '../core/pack.ts'

type C = CanvasRenderingContext2D
export function painted(w: number, h: number, draw: (c: C) => void) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d')!)
  const tex = new T.CanvasTexture(el)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
export function label(
  c: C,
  x: number,
  y: number,
  value: string,
  size = 16,
  color = '#c3c7b6',
  align: CanvasTextAlign = 'center',
  face = 'monospace',
) {
  c.textAlign = align
  c.textBaseline = 'middle'
  c.font = 'bold ' + size + 'px ' + face
  c.fillStyle = color
  c.fillText(value, x, y)
}
export function enamel() {
  const rand = randomSource(172)
  return painted(1024, 1024, (c) => {
    const map = c.createImageData(1024, 1024)
    for (let i = 0; i < map.data.length; i += 4) {
      const shade = 203 + rand() * 45 - (rand() > 0.996 ? rand() * 96 : 0)
      map.data[i] = map.data[i + 1] = map.data[i + 2] = shade
      map.data[i + 3] = 255
    }
    c.putImageData(map, 0, 0)
    for (let i = 0; i < 420; i++) {
      const x = rand() * 1024,
        y = rand() * 1024,
        r = rand() * 88 + 8
      const g = c.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, 'rgba(16,14,13,.10)')
      g.addColorStop(1, 'rgba(15,18,18,0)')
      c.fillStyle = g
      c.fillRect(x - r, y - r, r * 2, r * 2)
    }
    for (let j = 0; j < 460; j++) {
      const x = rand() * 1024,
        y = rand() * 1024
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + (rand() - 0.5) * 52, y + (rand() - 0.5) * 14)
      c.lineWidth = 0.2 + rand() * 1.5
      c.strokeStyle = rand() > 0.52 ? 'rgba(8,12,14,.37)' : 'rgba(255,255,246,.7)'
      c.stroke()
    }
  })
}
export function dialFace() {
  return painted(520, 252, (c) => {
    const g = c.createRadialGradient(241, 108, 44, 260, 112, 320)
    g.addColorStop(0, '#ffe298')
    g.addColorStop(0.55, '#fcb75e')
    g.addColorStop(0.85, '#a7501e')
    g.addColorStop(1, '#391b10')
    c.fillStyle = g
    c.fillRect(0, 0, 520, 252)
    const ox = 260,
      oy = 365
    c.lineCap = 'round'
    for (let i = 0; i <= 64; i++) {
      const a = (i - 32) * 0.02
      const k = i % 8 === 0 ? 30 : i % 4 === 0 ? 20 : 10
      c.save()
      c.translate(ox, oy)
      c.rotate(a)
      c.lineWidth = i % 8 === 0 ? 4 : 2
      c.strokeStyle = i > 47 ? '#a02514' : '#241f17'
      c.beginPath()
      c.moveTo(0, -283)
      c.lineTo(0, -283 - k)
      c.stroke()
      if (i % 8 === 0) label(c, 0, -334, String(i / 8), 23, c.strokeStyle as string)
      c.restore()
    }
    const a = -Math.PI / 2
    c.beginPath()
    c.arc(ox, oy, 283, a - 0.65, a + 0.31)
    c.strokeStyle = '#251c17'
    c.lineWidth = 4
    c.stroke()
    c.beginPath()
    c.arc(ox, oy, 286, a + 0.31, a + 0.65)
    c.strokeStyle = '#a93521'
    c.lineWidth = 12
    c.stroke()
    label(c, 260, 138, 'S I G N A L', 26, '#3d291d')
    label(c, 450, 211, 'dB', 19, '#63401e')
    label(c, 75, 211, 'S–8', 18, '#63401e')
    c.fillStyle = '#fffde21a'
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(325, 0)
    c.lineTo(196, 252)
    c.lineTo(0, 252)
    c.fill()
  })
}
export function freqFace() {
  return painted(512, 192, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 192)
    g.addColorStop(0, '#0d1311')
    g.addColorStop(0.55, '#322016')
    g.addColorStop(1, '#120d08')
    c.fillStyle = g
    c.fillRect(0, 0, 512, 192)
    const sets: Record<string, string> = {
      '1': 'bc',
      '2': 'abdeg',
      '5': 'acdfg',
      '6': 'acdefg',
      '8': 'abcdefg',
      '0': 'abcdef',
    }
    const segments = [
      [5, 0, 42, 8],
      [47, 5, 8, 45],
      [47, 56, 8, 45],
      [5, 98, 42, 8],
      [0, 56, 8, 45],
      [0, 5, 8, 45],
      [5, 49, 42, 8],
    ]
    c.save()
    c.translate(45, 43)
    c.transform(1, 0, -0.08, 1, 0, 0)
    Array.from('15680').forEach((d, i) => {
      for (const [j, seg] of segments.entries()) {
        const on = sets[d].includes('abcdefg'[j])
        c.shadowColor = '#ff5f14'
        c.shadowBlur = on ? 19 : 0
        c.fillStyle = on ? '#ffae57' : '#39241e'
        c.fillRect(seg[0], seg[1], seg[2], seg[3])
      }
      if (i === 2) c.fillRect(62, 96, 10, 10)
      c.translate(i === 2 ? 85 : 72, 0)
    })
    c.restore()
    label(c, 445, 123, 'MHz', 27, '#ed9d56')
    for (let i = 0; i < 34; i++) {
      c.fillStyle = i <= 25 ? '#c37634' : '#563624'
      c.fillRect(32 + i * 13.3, 169, 9, 5)
    }
  })
}
export function knobFace() {
  return painted(256, 256, (c) => {
    for (let i = 0; i < 40; i++) {
      c.save()
      c.translate(128, 128)
      c.rotate((i * Math.PI) / 20)
      c.strokeStyle = i % 2 === 0 ? '#40484a' : '#171d21'
      c.lineWidth = 4
      c.beginPath()
      c.moveTo(0, -107)
      c.lineTo(0, -127)
      c.stroke()
      c.restore()
    }
    const g = c.createLinearGradient(0, 0, 173, 222)
    g.addColorStop(0, '#687372')
    g.addColorStop(0.45, '#313a3e')
    g.addColorStop(0.52, '#292f32')
    g.addColorStop(1, '#171e24')
    c.fillStyle = g
    c.beginPath()
    c.arc(128, 128, 109, 0, Math.PI * 2)
    c.fill()
    c.lineWidth = 2
    c.strokeStyle = '#0a0f12'
    c.stroke()
    for (let i = 24; i < 102; i += 3) {
      c.strokeStyle = '#0e10142b'
      c.beginPath()
      c.arc(128, 128, i, 0, Math.PI * 2)
      c.stroke()
    }
    c.fillStyle = '#eace9a'
    c.fillRect(122, 21, 12, 35)
  })
}
export function scaleTicks() {
  return painted(360, 360, (c) => {
    for (let i = 0; i <= 40; i++) {
      c.save()
      c.translate(180, 180)
      c.rotate((i - 20) * 0.118)
      c.fillStyle = i > 33 ? '#ef8252' : '#b6b39d'
      c.fillRect(-2, -166, i % 5 ? 3 : 6, i % 5 ? 9 : 21)
      c.restore()
    }
  })
}
export function screwStamp() {
  return painted(128, 128, (c) => {
    const g = c.createLinearGradient(32, 0, 79, 122)
    g.addColorStop(0, '#b2b9b3')
    g.addColorStop(0.34, '#717a73')
    g.addColorStop(1, '#303332')
    c.fillStyle = g
    c.beginPath()
    c.arc(64, 64, 62, 0, Math.PI * 2)
    c.fill()
    c.translate(64, 64)
    c.rotate(-0.42)
    c.fillStyle = '#abb2a7'
    c.fillRect(-42, -6, 84, 20)
    c.fillStyle = '#161a18'
    c.fillRect(-42, -9, 84, 19)
  })
}
export function warningTape() {
  return painted(512, 64, (c) => {
    c.fillStyle = '#191c1a'
    c.fillRect(0, 0, 512, 64)
    c.fillStyle = '#d99238'
    for (let i = 0; i < 10; i++) {
      c.beginPath()
      c.moveTo(-42 + i * 68, 64)
      c.lineTo(0 + i * 68, 0)
      c.lineTo(32 + i * 68, 0)
      c.lineTo(-10 + i * 68, 64)
      c.fill()
    }
    const rand = randomSource(1431)
    for (let i = 0; i < 600; i++) {
      c.fillStyle = '#1815139e'
      c.fillRect(rand() * 512, rand() * 64, 1 + rand() * 8, rand() * 4)
    }
  })
}
export function keySheet(names: string[]) {
  return painted(1024, 1024, (c) => {
    for (const [i, key] of names.entries()) {
      c.save()
      c.translate((i % 8) * 128 + 64, Math.floor(i / 8) * 128 + 64)
      if (key.length >= 3) c.scale(0.68, 1)
      label(c, 0, 0, key, key.length === 1 ? 64 : 43, '#fff7db', 'center', 'Arial')
      c.restore()
    }
  })
}
export function halo() {
  return painted(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'rgba(255,255,255,.91)')
    g.addColorStop(0.2, 'rgba(255,255,255,.34)')
    g.addColorStop(0.48, 'rgba(255,255,255,.105)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}
