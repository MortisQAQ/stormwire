/** Offline balance harness. A reproducible scripted typist races the actual AI.
 * Change only the model below for experiments. No lobby, rendering or clock mocks.
 */
import { makeRoster, Match, difficulties, type Difficulty } from '../src/core/match.ts'
import { parsePack, randomSource } from '../src/core/pack.ts'
import source from '../src/packs/coast.json'
const pack = parsePack(source)

function trial(seed: number, skill: Difficulty, pace: number) {
  const roster = makeRoster([{ name: 'Pace', id: 'me', bot: false }], true, seed)
  const game = new Match(roster, pack, skill, seed)
  const { s } = game
  const p = s.racers[0]
  const random = randomSource(seed ^ 51283)
  while (s.phase !== 'over' && p.status !== 'out') {
    game.advance(s.start)
    let at = s.start + 420 + random() * 300
    while (s.phase === 'live' && p.status === 'typing') {
      const correct = s.text[p.index]
      const typo = random() < 0.018
      game.key(p.id, typo ? (correct === 'z' ? 'x' : 'z') : correct, at, s.round)
      at += (12000 / pace) * (0.68 + 0.64 * random()) + (typo ? 260 : 0)
    }
    game.skipAI()
    if (s.phase === 'break') game.advance(s.until)
  }
  return p.place
}

const n = Number(process.argv[2] || 150)
if (!Number.isInteger(n) || n < 1 || n > 10000) throw Error('Pass 1–10000 trials per cell')
const matrix = []
for (const pace of [15, 20, 25, 30, 35, 40, 45, 55, 65, 75]) {
  const row: Record<string, string | number> = { WPM: pace }
  for (const [i, name] of difficulties.entries()) {
    let survived = 0,
      champions = 0
    for (let seed = 1; seed <= n; seed++) {
      const place = trial(seed, i as Difficulty, pace)
      if (place <= 4) survived++
      if (place === 1) champions++
    }
    row[name] = Math.round((survived / n) * 100) + ' / ' + Math.round((champions / n) * 100)
  }
  matrix.push(row)
}
console.log(n + ' simulated runs per cell. Shown as % past round 1 / % champion.')
console.table(matrix)
