import { correctedIndex, type Rules } from './rules.ts'

export const difficulties = ['轻松', '标准', '风暴'] as const
export type Difficulty = 0 | 1 | 2
type Profile = { opening: number; final: number; typo: number }
export const profiles: readonly Profile[] = [
  { opening: 14, final: 17.5, typo: 0.032 },
  { opening: 26.5, final: 34.5, typo: 0.022 },
  { opening: 48, final: 62, typo: 0.014 },
]

export interface Strike {
  at: number
  id: string
  wrong: boolean
}
export interface Heat {
  text: string
  start: number
  rules: Rules
  round: number
  rounds: number
}

/** Plan one station at a time. A bot cannot inspect the human's pace, the other
 * stations or future input. The host applies this schedule through Match.strike.
 */
export function planBot(id: string, heat: Heat, skill: Difficulty, random: () => number): Strike[] {
  const profile = profiles[skill]
  const { text, start, rules, round, rounds } = heat
  const fraction = rounds === 1 ? 0.5 : (round - 1) / (rounds - 1)
  const baseline = profile.opening + (profile.final - profile.opening) * fraction
  const speed = baseline * (0.76 + 0.48 * random())
  let at = start + 290 + random() * 480
  const events: Strike[] = []
  let i = 0,
    errors = 0
  while (i < text.length) {
    // A small hesitation after a mistake, followed by one guaranteed recovery
    // stroke. This also bounds work for packs that rewind the entire sentence.
    if (random() < profile.typo) {
      events.push({ id, at, wrong: true })
      if (++errors >= rules.maxErrors) break
      i = correctedIndex(rules.onError, text, i)
      at += 400 + random() * 340
    }
    events.push({ id, at, wrong: false })
    const wordBreak = text[i++] === ' ' ? 70 + random() * 90 : 0
    at += (12000 / speed) * (0.59 + 0.82 * random()) + wordBreak
  }
  return events
}
