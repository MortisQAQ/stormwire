import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PlaySession, initialState, echo, type PresentationEvent } from '../src/client/session.ts'
import { race, standard } from './support.ts'
import { introMs } from '../src/core/match.ts'

test('a solo pause freezes players, elapsed time and countdown, even across several settings pages', () => {
  let state = initialState()
  const events: PresentationEvent[] = []
  const session = new PlaySession({
    update: (next) => (state = next),
    effect: (e) => events.push(e),
    notice: assert.fail,
  })
  const now = 1000
  session.startSolo(standard, 1, 991, now)
  session.tick(now + 400)
  const snapshot = structuredClone(state)
  session.pause(now + 400)
  session.pause(now + 700)
  session.tick(now + 300000)
  assert.deepEqual(snapshot, state)
  session.resume(now + 300400)
  session.tick(now + 300000 + introMs)
  assert.equal(state.match!.phase, 'live')
  const char = state.match!.text[0]
  session.strike(char, now + 300000 + introMs)
  assert.equal(state.match!.racers[0].index, 1)
  assert.equal(events.filter((e) => e.type === 'key').length, 1)
  assert.equal(snapshot.match!.racers[0].index, 0)
  session.exit()
  assert.deepEqual(state, initialState())
})
test('a solo win fast forwards only the AI without shortening the intermission', () => {
  let state = initialState(),
    t = 1000
  const events: PresentationEvent[] = []
  const session = new PlaySession({
    update: (next) => (state = next),
    effect: (e) => events.push(e),
    notice: assert.fail,
  })
  session.startSolo(standard, 1, 1234, t)
  for (let i = 0; i < 3; i++) {
    t += introMs + 5
    session.tick(t)
    assert.equal(state.match!.phase, 'live')
    for (const c of state.match!.text) session.strike(c, (t += 70))
    if (i < 2) {
      assert.equal(state.match!.phase, 'break')
      assert.equal(state.match!.until - state.match!.now, 3000)
      session.tick((t += 3000))
    }
  }
  assert.equal(state.match!.winner, 'local')
  assert.equal(events.filter((e) => e.type === 'win').length, 1)
  assert.equal(events.filter((e) => e.type === 'pass').length, 2)
})
test('local echo agrees with the authority without claiming the finish', () => {
  for (const onError of ['retry', 'word', 'line'] as const) {
    const m = race(2, { onError }),
      s = m.s
    m.advance(s.start)
    const copy = structuredClone(s)
    const p = copy.racers[0]
    const compare = (key: string) => {
      echo(copy, p, key)
      m.key('0', key, s.now + 120, 1)
      for (const field of ['index', 'errors', 'total', 'misses'] as const)
        assert.equal(p[field], s.racers[0][field])
    }
    for (const key of s.text.slice(0, 7)) compare(key)
    compare(s.text[7] === 'z' ? 'x' : 'z')
    for (const key of s.text.slice(p.index)) compare(key)
    assert.equal(s.winner, '0')
    assert.equal(copy.winner, '')
    assert.equal(p.status, 'typing')
    assert.equal(copy.phase, 'live')
    echo(copy, p, 'x')
    assert.equal(p.index, s.text.length)
  }
})
