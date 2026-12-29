import distress from '../src/packs/distress.json'
import { parsePack } from '../src/core/pack.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  makeRoster,
  Match,
  ranking,
  accuracy,
  wpm,
  introMs,
  type Difficulty,
} from '../src/core/match.ts'
import { randomSource } from '../src/core/pack.ts'
import { formats, corrections, type Format, type Correction } from '../src/core/rules.ts'
import { race, play, miss, people, standard } from './support.ts'

test('a match rejects a solo entrant, duplicates or a ninth player', () => {
  for (const entrants of [people(1), people(9), [people(1)[0], people(1)[0]]]) {
    assert.throws(() => new Match(entrants, standard, 1, 1))
  }
})
test('the countdown, stale inputs, and an eliminated station cannot change progress', () => {
  const m = race(),
    s = m.s
  assert.equal(m.key('0', s.text[0], introMs - 1, 1), 'ignored')
  assert.equal(m.key('0', s.text[0], introMs, 0), 'ignored')
  assert.equal(m.key('0', s.text[0], introMs - 1, 1), 'ignored')
  assert.equal(m.key('0', s.text[0], NaN, 1), 'ignored')
  assert.equal(m.key('0', s.text[0].toUpperCase(), introMs, 1), 'hit')
  assert.equal(m.key('0', '粘贴', s.now + 1, 1), 'ignored')
  assert.equal(miss(m), 'miss')
  assert.equal(s.racers[0].index, 1)
  miss(m)
  miss(m)
  const p = s.racers[0]
  assert.equal(p.place, 8)
  assert.equal(p.loss, 'errors')
  assert.equal(p.status, 'out')
  assert.equal(m.key('0', s.text[1], s.now + 1, 1), 'ignored')
  assert.equal(accuracy(p), 25)
})
test('a miss never rounds up to perfect accuracy', () => {
  assert.equal(accuracy({ total: 0, misses: 0 }), 100)
  assert.equal(accuracy({ total: 239, misses: 0 }), 100)
  assert.equal(accuracy({ total: 239, misses: 1 }), 99.6)
  assert.equal(accuracy({ total: 963, misses: 1 }), 99.9)
  assert.equal(accuracy({ total: 2500, misses: 1 }), 99.9)
})
test('three rounds are distinct, reset lost signals and retain cumulative WPM', () => {
  const m = race(),
    s = m.s
  const prompts = new Set()
  for (const n of [4, 2, 1]) {
    assert.equal(s.phase, 'ready')
    assert.equal(s.cutoff, n)
    assert.equal(s.order.length, 2 * n)
    assert.equal(s.racers[0].errors, 0)
    prompts.add(s.text)
    m.advance(s.start)
    miss(m)
    for (let i = 0; i < n; i++) play(m, i)
    if (n > 1) {
      assert.equal(s.phase, 'break')
      m.advance(s.until)
    }
  }
  assert.equal(s.winner, '0')
  assert.equal(prompts.size, 3)
  assert.equal(s.racers[0].misses, 3)
  assert.ok(wpm(s.racers[0], s) > 100)
  assert.deepEqual(
    ranking(s).map((p) => p.place),
    [1, 2, 3, 4, 5, 6, 7, 8],
  )
})
test('time expires before a key at the deadline, ties use errors then arrival, AFK is eliminated', () => {
  const m = race(4),
    s = m.s
  m.advance(s.start)
  play(m, 2, 4)
  miss(m, 2)
  play(m, 1, 4)
  play(m, 0, 4)
  assert.equal(m.key('3', s.text[0], s.until, s.round), 'ignored')
  assert.equal(s.phase, 'break')
  assert.deepEqual(
    ranking(s).map((p) => p.id),
    ['1', '0', '2', '3'],
  )
  assert.equal(s.racers[3].loss, 'timeout')
  m.advance(s.until)
  m.advance(s.start)
  m.advance(s.until)
  assert.equal(s.phase, 'over')
  assert.equal(s.winner, '')
})
test('an early disconnect can award the remaining typist a win with actual elapsed time', () => {
  const m = race(2),
    s = m.s
  m.advance(s.start)
  play(m, 0, 5)
  m.drop('1', s.start + 5000)
  assert.equal(s.phase, 'over')
  assert.equal(s.winner, '0')
  assert.equal(wpm(s.racers[0], s), 12)
  m.drop('0', s.now + 1)
  assert.equal(s.winner, '0')
})
test('a qualified station that disconnects frees its place before the heat closes', () => {
  const m = race(),
    s = m.s
  m.advance(s.start)
  play(m, 0)
  play(m, 1)
  m.drop('0', s.now + 1)
  play(m, 2)
  play(m, 3)
  play(m, 4)
  assert.equal(s.phase, 'break')
  assert.deepEqual(
    ranking(s)
      .slice(0, 4)
      .map((p) => p.place),
    [1, 2, 3, 4],
  )
  assert.equal(s.racers[0].place, 8)
  m.drop('1', s.now + 2)
  m.advance(s.until)
  assert.equal(s.order.length, 3)
  assert.equal(s.cutoff, 2)
})
test('the same wrong key rewinds according to the pack', () => {
  for (const correction of Object.keys(corrections) as Correction[]) {
    const m = race(2, { onError: correction, maxErrors: 2 }),
      s = m.s
    m.advance(s.start)
    const second = s.text.indexOf(' ') + 1
    play(m, 0, second + 1)
    miss(m)
    const p = s.racers[0]
    assert.equal(p.index, { word: second, line: 0, retry: second + 1 }[correction])
    miss(m)
    assert.equal(s.winner, '1')
  }
})
test('skipping finished solo heats never bypasses another human', () => {
  const m = new Match(makeRoster(people(2), true, 55), standard, 0, 55)
  m.advance(m.s.start)
  play(m, 0)
  const snapshot = structuredClone(m.s)
  m.skipAI()
  assert.deepEqual(m.s, snapshot)
  play(m, 1)
  m.skipAI()
  assert.equal(m.s.phase, 'break')
})
test('seeded simulation gives identical results with large and small frame steps', () => {
  let simulations = 0
  for (const format of Object.keys(formats) as Format[])
    for (const onError of Object.keys(corrections) as Correction[]) {
      for (let count = 2; count <= 8; count++)
        for (let seed = 1; seed <= 12; seed++) {
          const roster = people(count).map((p) => ({ ...p, bot: true }))
          const pack = {
            ...(format === 'chase' ? parsePack(distress) : standard),
            rules: { format, onError, maxErrors: 1 + (seed % 5) },
          }
          const skill = (seed % 6) as Difficulty
          const a = new Match(roster, pack, skill, seed)
          const b = new Match(roster, pack, skill, seed)
          const rand = randomSource(seed)
          for (let t = 0; t < 500000 && a.s.phase !== 'over'; t += 100 + rand() * 500) a.advance(t)
          a.advance(500000)
          b.advance(500000)
          assert.deepEqual(a.s, b.s)
          assert.equal(a.s.phase, 'over')
          assert.deepEqual(
            ranking(a.s).map((p) => p.place),
            Array.from({ length: count }, (_, i) => i + 1),
          )
          if (a.s.winner) assert.equal(ranking(a.s)[0].id, a.s.winner)
          simulations++
        }
    }
  assert.equal(simulations, 756)
})
