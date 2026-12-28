/** Run the production simulation with a seeded typist. The first eight seconds
 * are excluded from proximity counts to avoid giving credit for a tied start.
 */
import source from '../src/packs/distress.json'
import sounding from '../src/packs/sounding.json'
import ballast from '../src/packs/ballast.json'
import midwatch from '../src/packs/midwatch.json'
import { parsePack, randomSource } from '../src/core/pack.ts'
import { Match, makeRoster, type Difficulty } from '../src/core/match.ts'
import { levels } from '../src/core/bots.ts'
const packs = [sounding, ballast, source, midwatch]
const packId = process.argv[3] ?? sounding.id
const selected = packs.find((entry) => entry.id === packId)
if (!selected) throw Error('Choose ' + packs.map((p) => p.id).join(', '))
const pack = parsePack(selected)
console.log('Campaign:', pack.id)
const trials = Number(process.argv[2] || 80)
if (!Number.isInteger(trials) || trials < 1 || trials > 1000) throw Error('Use 1–1000 trials per row')

function race(skill: Difficulty, pace: number, seed: number, rate: number) {
  const rand = randomSource(seed ^ 31752)
  const game = new Match(
    makeRoster([{ id: 'test', name: 'Test', bot: false }], true, seed),
    pack,
    skill,
    seed,
  )
  const { s } = game,
    me = s.racers[0]
  let at = s.start + 240 + rand() * 240
  let close = 0,
    checks = 0,
    fronts = 0,
    lead = 0,
    duels = 0
  game.advance(s.start)
  while (s.phase === 'live' && me.status === 'typing') {
    const char = s.text[me.index]
    const typo = rand() < rate
    game.key(me.id, typo ? (char === 'w' ? 'q' : 'w') : char, at, s.round)
    const others = s.racers.filter((r) => r.bot && r.status !== 'out')
    if (at - s.start > 8000 && others.length) {
      if (others.some((r) => Math.abs(me.index - r.index) <= 10)) close++
      checks++
      if (s.cutoff === 1) duels++
      const delta = me.index - Math.max(...others.map((r) => r.index))
      if (Math.abs(delta) >= 3) {
        if (lead && Math.sign(delta) !== lead) fronts++
        lead = Math.sign(delta)
      }
    }
    at += (12000 / pace) * (0.67 + rand() * 0.66) + (typo ? 210 : 0)
  }
  return {
    won: +(me.place === 1),
    final: +!!duels,
    close: close / Math.max(1, checks),
    duration: (s.now - s.start) / 1000,
    fronts,
    rewinds: me.surges,
  }
}
const rows = []
for (const [skill, pace, rate] of [
  [0, 20, 0.018],
  [1, 42, 0.018],
  [2, 72, 0.018],
  [3, 95, 0.015],
  [3, 100, 0.015],
  [3, 105, 0.015],
  [3, 110, 0.015],
  [3, 110, 0.03],
  [3, 120, 0.015],
  [4, 115, 0.015],
  [4, 120, 0.015],
  [4, 125, 0.015],
  [5, 130, 0.015],
  [5, 140, 0.015],
] as const) {
  const results = Array.from({ length: trials }, (_, i) => race(skill, pace, 8624 + i * 2539, rate))
  const mean = (key: keyof ReturnType<typeof race>) => results.reduce((n, t) => n + t[key], 0) / trials
  const pct = (n: number) => Math.round(n * 100) + '%'
  rows.push({
    tier: levels[skill],
    wpm: pace,
    error: rate,
    win: pct(mean('won')),
    duel: pct(mean('final')),
    near: pct(mean('close')),
    leadSwaps: +mean('fronts').toFixed(2),
    trips: +mean('rewinds').toFixed(1),
    seconds: Math.round(mean('duration')),
  })
}
console.table(rows)
