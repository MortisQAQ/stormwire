import { Match, type Entrant, type Difficulty } from '../src/core/match.ts'
import { parsePack } from '../src/core/pack.ts'
import type { Rules } from '../src/core/rules.ts'
import coast from '../src/packs/coast.json'

export const standard = parsePack(coast)
export const people = (count: number): Entrant[] =>
  Array.from({ length: count }, (_, i) => ({ id: String(i), bot: false, name: 'op' + i }))
export const race = (count = 8, rules: Partial<Rules> = {}, skill: Difficulty = 1) =>
  new Match(people(count), { ...standard, rules }, skill, 442)
export function play(match: Match, who: number, n?: number) {
  const s = match.s
  const p = s.racers[who]
  for (const char of s.text.slice(p.index, p.index + (n ?? s.text.length)))
    match.key(p.id, char, s.now + 75, s.round)
}
export function miss(match: Match, who = 0) {
  const { s } = match
  return match.key(String(who), s.text[s.racers[who].index] === 'a' ? 'z' : 'a', s.now + 10, s.round)
}
