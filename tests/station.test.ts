import { dawnFrame } from '../src/art/ascent.ts'
import { createBrine } from '../src/art/brine.ts'
import { windowGlass } from '../src/art/glass.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { framing, carriageX } from '../src/art/optics.ts'
import { Moorings, panFor, berth, type Operator } from '../src/art/line.ts'
import { parsePackFile } from '../src/core/pack.ts'
import { passageLengths } from '../src/client/course.ts'
import plan from '../src/art/plan.json'
import standard from '../src/packs/sounding.json'
import deep from '../src/packs/ballast.json'

test('the flooded shaft dispatches use the standard chase and stay inside the workshop envelope', () => {
  for (const [raw, avg, range] of [
    [standard, 646, '630–662'],
    [deep, 963, '929–995'],
  ] as const) {
    const pack = parsePackFile(JSON.stringify(raw))
    assert.equal(pack.rules?.format, 'chase')
    assert.equal(pack.lines.length, 8)
    assert.deepEqual(passageLengths(pack), { average: avg, range })
    assert.ok(pack.lines.every((l) => /^[a-z]+(?: [a-z]+)*$/.test(l)))
  }
})

test('the projected platen and the paper share an origin at every supported aspect', () => {
  for (const [w, h] of [
    [320, 640],
    [390, 844],
    [555, 404],
    [820, 1180],
    [880, 768],
    [1280, 720],
    [1440, 810],
    [2112, 960],
    [3440, 1440],
    [5120, 1440],
  ]) {
    const v = framing(w, h)
    const halfH = (v.narrow ? 207 : 181) * v.scale
    const halfW = (v.narrow ? 202 : 440) * v.scale
    assert.ok(v.center > halfH && h - v.center >= halfH && w >= halfW * 2)
    assert.ok(
      Math.abs(v.center + halfH - (v.origin + (plan.screen.cy + plan.screen.height / 2) * v.front)) <
        0.01,
    )
    assert.ok(Math.abs(plan.screen.width * v.front - 2 * halfW) < 0.01)
    assert.ok(v.height > 0 && v.width <= w && v.width > 0)
    if (!v.narrow) assert.ok(Math.abs(v.origin + plan.screen.cy * v.scale - v.center) < 0.01)
  }
  for (const width of [22, 37]) {
    const row = Array.from({ length: width }, (_, i) => carriageX(i, width))
    assert.ok(row.every((x, i) => Math.abs(x) < 388 && (!i || x > row[i - 1])))
  }
})

const roster = (n: number) =>
  Array.from({ length: n }, (_, i): Operator => ({ id: 'op' + i, status: 'typing', index: 0, total: 0 }))
test('each perspective gets a stable berth, panned to the same side as the visible capsule', () => {
  for (let n = 2; n <= 8; n++) {
    const members = roster(n)
    for (let self = 0; self < n; self++) {
      const deck = new Moorings()
      const target = self === 0 ? 1 : 0
      deck.sync(members, members[self].id, 4, [members[target]], members[target].id)
      const poses = deck.frame(4, 1440, 318, false)
      assert.equal(poses.length, n - 1)
      assert.equal(new Set(poses.map((p) => p.slot)).size, n - 1)
      assert.ok(poses.every((p) => p.visible && p.x >= p.size * 0.5 && p.x < 1440 - p.size * 0.5))
      assert.deepEqual(
        poses.filter((p) => p.warning && p.rival).map((p) => p.slot),
        [berth(target, self)],
      )
      assert.equal(panFor(berth(self, self)), 0)
      for (const p of poses) {
        const pan = panFor(p.slot)
        assert.ok(Math.abs(pan) <= 1 && Math.abs((p.x / 1440 - 0.5) * 2.45 - pan) < 0.025)
      }
    }
  }
})

test('two disconnected lines retain the audio stagger through coalesced snapshots', () => {
  const members = roster(8)
  const deck = new Moorings()
  deck.sync(members, 'op2', 4)
  deck.release('op0', 5)
  deck.release('op3', 5.235)
  members[0].status = members[3].status = 'out'
  deck.sync(members, 'op2', 5)
  const lit = (t: number) => deck.frame(t, 1400, 320, false).filter((p) => p.dropped < 0).length
  assert.equal(lit(4.99), 7)
  assert.equal(lit(5.1), 6)
  assert.equal(lit(5.25), 5)
  const falling = deck.frame(5.5, 1400, 320, false).find((p) => p.slot === berth(0, 2))!
  assert.ok(falling.visible && falling.dropped > 0.4)
  assert.equal(deck.frame(7, 1400, 320, false).filter((p) => p.visible).length, 5)
  deck.reset()
  assert.equal(lit(0), 7)
  const first = structuredClone(deck.frame(0, 1400, 320, true))
  assert.deepEqual(deck.frame(18, 1400, 320, true), first)
  deck.release('op0', 19)
  deck.sync(members, 'op2', 19)
  assert.equal(deck.frame(19, 1400, 320, true).filter((p) => p.visible).length, 5)
})

test('the surface covers the whole port with the rescue light inside it', () => {
  for (const [w, h] of [
    [320, 640],
    [390, 844],
    [1024, 600],
    [1280, 720],
    [1440, 810],
    [3440, 1440],
  ]) {
    const v = framing(w, h)
    const { width, height, x, y } = dawnFrame(v.width, v.height, 3)
    assert.ok(x <= 0 && y <= 0)
    assert.ok(x + width >= v.width - 0.01 && y + height >= v.height - 0.01)
    const lamp = x + width * 0.448
    assert.ok(lamp > 0 && lamp < v.width)
    assert.ok(y + height * 0.465 > 0 && y + height * 0.465 < v.height)
  }
})

test('pressure effects are local, deterministic, finite, and return to rest', () => {
  // Record 2D draw calls without requiring a GPU or a browser.
  const calls: unknown[] = []
  const ctx: CanvasRenderingContext2D = new Proxy({} as CanvasRenderingContext2D, {
    get:
      (_, op) =>
      (...args: unknown[]) => {
        for (const n of args) if (typeof n === 'number') assert.ok(Number.isFinite(n))
        calls.push([op, ...args])
        return op === 'createLinearGradient' ? { addColorStop() {} } : undefined
      },
  })
  const brine = createBrine(533)
  const glass = windowGlass()
  function draw(t: number, still = false) {
    calls.length = 0
    if (!still) brine.paint(ctx, 1440, 240, t)
    glass.paint(ctx, 1440, 240, t, still)
    return JSON.stringify(calls)
  }
  const still = draw(5, true)
  const clear = draw(5)
  for (let i = 0; i < 8; i++) brine.surge(0.2 + i * 0.06, 0.7, 0.058, 4.1)
  glass.strike(4.98)
  glass.vent(4.59)
  const impact = draw(5)
  assert.notEqual(impact, clear)
  assert.equal(draw(5, true), still)
  assert.equal(draw(5), impact)
  const settled = draw(25)
  brine.reset()
  glass.reset()
  assert.equal(draw(25), settled)
  assert.equal(draw(5), clear)
})
