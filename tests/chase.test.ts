import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePack, parsePackFile } from '../src/core/pack.ts'
import { Match, ranking, makeRoster, introMs } from '../src/core/match.ts'
import { applyChaseKey, courseGates, recoverAfter, rewindCap } from '../src/core/chase.ts'
import { RaceSignals } from '../src/client/signals.ts'
import { passageLengths, raceView, wrapRows } from '../src/client/course.ts'
import { echo, initialState, PlaySession, type PresentationEvent } from '../src/client/session.ts'
import sounding from '../src/packs/sounding.json'
import ballast from '../src/packs/ballast.json'
import distress from '../src/packs/distress.json'
import midwatch from '../src/packs/midwatch.json'
import { isPace, presetFor, levels } from '../src/core/bots.ts'
import { people, play, miss } from './support.ts'

const campaign = parsePack(distress)
function start(n = 8) {
  const m = new Match(people(n), campaign, 3, 217)
  m.advance(introMs)
  return m
}

test('the two distances use identical rules and display actual character counts', () => {
  const marathon = parsePack(midwatch)
  assert.deepEqual(campaign.rules, marathon.rules)
  assert.deepEqual(passageLengths(marathon), { average: 986, range: '898–1075' })
  assert.equal(passageLengths({ ...marathon, lines: [marathon.lines[0]] }).range, '925')
  assert.equal(passageLengths(campaign).range, '629–667')
  assert.ok(campaign.lines.every((s) => s.length >= 600 && s.length <= 700))
  assert.ok(marathon.lines.every((s) => s.length >= 850 && s.length <= 1100))
})

test('the shipped campaigns support every roster and fit the public pack limits', () => {
  const packs = [campaign, ...[midwatch, sounding, ballast].map((p) => parsePack(p))]
  for (const pack of packs) {
    assert.deepEqual(pack.rules, campaign.rules)
    assert.deepEqual(parsePackFile(JSON.stringify(pack)), pack)
    assert.ok(pack.lines.length >= 8)
  }
  for (const line of packs.flatMap((p) => p.lines)) {
    for (const width of [22, 37]) {
      const rows = wrapRows(line, width)
      assert.equal(rows.map((l) => l.text).join(''), line)
      assert.ok(rows.every((l) => l.text.length <= width && line.startsWith(l.text, l.start)))
      assert.ok(rows.slice(0, -1).every((l) => l.text.endsWith(' ')))
    }
    for (const count of [1, 2, 3, 4]) {
      const gates = courseGates(line, count)
      assert.equal(gates.length, count)
      assert.equal(gates.at(-1), line.length)
      assert.ok(gates.every((g, i) => g > (gates[i - 1] || 0)))
      assert.ok(gates.slice(0, -1).every((g) => line[g - 1] === ' '))
    }
  }
  const valid = 'water '.repeat(16).trim() + 's'
  assert.equal(valid.length, 96)
  const parse = (text: string) => parsePack({ ...campaign, lines: [text] })
  assert.doesNotThrow(() => parse(valid))
  assert.throws(() => parse(valid.slice(0, 95)))
  assert.throws(() => parse('sea '.repeat(301).trim()))
  assert.throws(
    () =>
      parsePack({
        ...campaign,
        lines: Array.from(
          { length: 70 },
          (_, i) =>
            campaign.lines[0] + ' ' + String.fromCharCode(65 + Math.floor(i / 26), 65 + (i % 26)),
        ),
      }),
    /32 KB/,
  )
})

test('8 to 6 to 4 to 2 to 1 uses a single start, text, clock, input stream and cumulative lead', () => {
  const m = start(),
    s = m.s
  const { text, start: at, until } = s
  const leader = s.racers[0],
    next = s.racers[1]
  play(m, 1, 90)
  miss(m, 1)
  for (const [i, cut] of [6, 4, 2, 1].entries()) {
    const gate = s.gates![i]
    play(m, 0, gate - leader.index - 1)
    assert.equal(s.round, i + 1)
    play(m, 0, 1)
    assert.equal(s.start, at)
    assert.equal(s.text, text)
    assert.equal(leader.index, gate)
    assert.equal(next.index, 90 + i)
    assert.equal(next.misses, 1)
    assert.equal(s.racers.filter((p) => p.status !== 'out').length, cut)
    if (cut > 1) {
      assert.equal(s.phase, 'live')
      assert.equal(s.until, until)
      assert.equal(m.key('1', text[next.index], s.now + 1, i + 1), 'hit')
      assert.equal(m.key('1', text[next.index], s.now + 1, s.round + 1), 'ignored')
    }
  }
  assert.equal(s.phase, 'over')
  assert.equal(s.winner, '0')
  assert.deepEqual(
    ranking(s).map((p) => p.place),
    [1, 2, 3, 4, 5, 6, 7, 8],
  )
  assert.equal(leader.elapsed, s.now - s.start)
})

test('overload consumes a bounded amount, with no blocked keys or duplicate gate', () => {
  const m = start(),
    s = m.s,
    p = s.racers[0]
  play(m, 0, s.gates![0])
  const before = p.index
  miss(m)
  assert.equal(p.index, before)
  miss(m)
  assert.equal(p.errors, 2)
  miss(m)
  assert.ok(p.index < before && p.index >= before - rewindCap)
  assert.equal(p.surges, 1)
  assert.equal(p.errors, 0)
  assert.equal(p.misses, 3)
  assert.equal(p.status, 'typing')
  const back = before - p.index
  play(m, 0, back)
  assert.equal(s.round, 2)
  assert.equal(s.racers.filter((p) => p.status === 'out').length, 2)
  miss(m)
  play(m, 0, recoverAfter - 1)
  assert.equal(p.errors, 1)
  play(m, 0, 1)
  assert.equal(p.errors, 0)
  assert.equal(p.total - p.index, back)
})

test('prediction and the authority agree on retry, word, line and all lamp counts', () => {
  for (const onError of ['word', 'line', 'retry'] as const)
    for (const maxErrors of [1, 2, 3, 4, 5]) {
      const m = new Match(
        people(2),
        { ...campaign, rules: { format: 'chase', onError, maxErrors } },
        3,
        7,
      )
      m.advance(introMs)
      const { s } = m,
        p = s.racers[0],
        prediction = { ...p }
      for (let i = 0; i < 90; i++) {
        const key =
          i >= 42 && i < 42 + maxErrors ? (s.text[p.index] === 'x' ? 'y' : 'x') : s.text[p.index]
        echo(s, prediction, key)
        m.key('0', key, s.now + 45, 1)
        for (const k of ['index', 'errors', 'total', 'streak', 'surges', 'misses'] as const)
          assert.equal(prediction[k], p[k])
      }
      assert.equal(p.surges, 1)
      assert.equal(p.misses, maxErrors)
      if (onError === 'line') assert.equal(p.total - p.index, 12)
      if (onError === 'retry') assert.equal(p.total, p.index)
    }
  const state = { index: 0, total: 0, errors: 2, misses: 2, streak: 0, surges: 0 }
  applyChaseKey(state, 'a test', { format: 'chase', onError: 'word', maxErrors: 3 }, true)
  assert.equal(state.index, 0)
})

test('tie-break, chasing the cut, partial rosters, early exits and idle timeouts', () => {
  for (let n = 2; n <= 8; n++) {
    const m = start(n),
      s = m.s
    for (let i = 0; i < n; i++) play(m, i, 3)
    miss(m)
    assert.equal(ranking(s).at(-1)?.id, '0')
    const view = raceView(s, s.racers[0])
    assert.equal(view.danger, true)
    assert.equal(view.rival.id, String(s.cutoff))
    assert.equal(view.gap, 0)
    play(m, 1)
    assert.equal(s.winner, '1')
    assert.equal(s.phase, 'over')
  }
  const m = start()
  for (const id of ['1', '2', '3']) m.drop(id, m.s.now)
  play(m, 0)
  assert.deepEqual(
    ranking(m.s).map((p) => p.place),
    [1, 2, 3, 4, 5, 6, 7, 8],
  )
  const afk = start()
  afk.advance(afk.s.until)
  assert.equal(afk.s.phase, 'over')
  assert.equal(afk.s.winner, '')
  const pair = start(2)
  play(pair, 1, 4)
  pair.advance(pair.s.until)
  assert.equal(pair.s.winner, '1')
})

test('all seven dropouts, even on the winning key, fire once and in the right phase', () => {
  const events: PresentationEvent[] = []
  let state = initialState()
  const session = new PlaySession({
    effect: (e) => events.push(e),
    update: (next) => (state = next),
    notice: assert.fail,
  })
  session.startSolo(campaign, 3, 153, 0)
  const passage = state.match!.text
  for (const [i, key] of [...passage].entries()) session.strike(key, introMs + 50 * i)
  assert.equal(state.match?.winner, 'local')
  const dropped = events.filter((e) => e.type === 'eliminated')
  assert.equal(new Set(dropped.map((e) => e.id)).size, 7)
  assert.equal(dropped.length, 7)
  assert.deepEqual(
    dropped.map((e) => e.delay),
    [0, 0.235, 0, 0.235, 0, 0.235, 0],
  )
  assert.deepEqual(
    events.filter((e) => e.type === 'checkpoint').map((e) => e.left),
    [6, 4, 2],
  )
  assert.equal(events.filter((e) => e.type === 'count' && e.remaining === 0).length, 1)
  assert.equal(events.at(-1)?.type, 'win')
})

test('both eliminated seats sound together once, subsequent cuts do not interrupt results', () => {
  const m = start(),
    signals = new RaceSignals(),
    events: PresentationEvent[] = []
  const update = () => signals.update(m.s, m.s.racers[7], (e) => events.push(e), 'result')
  play(m, 0, m.s.gates![0])
  update()
  update()
  assert.equal(events.length, 2)
  play(m, 0)
  update()
  assert.equal(events.length, 2)
})

test('preplanned bot pace cannot change in response to how fast I type', () => {
  const players = makeRoster(people(1), true, 76)
  const a = new Match(players, campaign, 3, 607),
    b = new Match(players, campaign, 3, 607)
  a.advance(introMs)
  play(a, 0, 111)
  b.advance(a.s.now)
  assert.deepEqual(a.s.racers.slice(1), b.s.racers.slice(1))
})
test('an eliminated station keeps the exact original cut margin, even after the leader finishes', () => {
  const m = start()
  for (let i = 0; i <= 7; i++) play(m, i, 30 - i)
  play(m, 0, m.s.gates![0] - 30)
  assert.equal(m.s.racers[7].cut?.gap, 2)
  assert.equal(m.s.racers[6].cut?.gap, 1)
  play(m, 0)
  assert.equal(m.s.racers[7].cut?.gap, 2)
  assert.equal(m.s.racers[1].cut?.gap, m.s.text.length - 29)
})
test('fine tuning uses exactly the requested pace, bounds untrusted settings and keeps presets stable', () => {
  for (const invalid of [null, '90', NaN, Infinity, 1.5, 19, 160.5, 161])
    assert.equal(isPace(invalid), false)
  for (const wpm of [20, 31, 95, 103, 160]) assert.equal(isPace(wpm), true)
  const peopleAndBots = makeRoster(people(1), true, 871)
  function afterTen(skill: 0 | 1 | 2 | 3 | 4 | 5, pace?: number) {
    const m = new Match(peopleAndBots, campaign, skill, 208, 0, pace)
    m.advance(introMs + 10000)
    return m.s.racers.map((p) => p.index)
  }
  for (const pace of levels) assert.deepEqual(afterTen(1, pace), afterTen(presetFor(pace)))
  assert.deepEqual(afterTen(2, 500), afterTen(2))
  assert.ok(afterTen(1, 112)[1] > afterTen(1, 105)[1])
})
