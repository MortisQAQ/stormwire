import { applyChaseKey } from './chase.ts'
import { correctedIndex, type Rules } from './rules.ts'
import { paceScale, type Language } from './language.ts'

export const difficulties = ['轻松', '标准', '强风', '风暴', '狂澜', '极限'] as const
export type Difficulty = 0 | 1 | 2 | 3 | 4 | 5
export const levels = [20, 42, 72, 105, 120, 135] as const
export const minPace = 20,
  maxPace = 160
export function isPace(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= minPace && value <= maxPace
}
/** Presets also group time limits and mistake rates. A manual pace
 * overrides only the target rate, never the rules of the course. */
export function presetFor(pace: number): Difficulty {
  let closest: Difficulty = 0
  for (const [i, level] of levels.entries()) {
    if (Math.abs(pace - level) < Math.abs(pace - levels[closest])) closest = i as Difficulty
  }
  return closest
}
export function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < levels.length
}
type Profile = { opening: number; final: number; typo: number }
export const profiles: readonly Profile[] = [
  { opening: 14, final: 17.5, typo: 0.032 },
  { opening: 26.5, final: 34.5, typo: 0.022 },
  { opening: 48, final: 62, typo: 0.014 },
  { opening: 101, final: 132, typo: 0.011 },
  { opening: 119, final: 157, typo: 0.01 },
  { opening: 138, final: 186, typo: 0.008 },
]

export interface Strike {
  at: number
  id: string
  wrong: boolean
}
export interface Heat {
  text: string
  lang?: Language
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
  let at = start + 290 + random() * 480 + (heat.lang === 'zh' ? 42000 / speed : 0)
  const events: Strike[] = []
  let i = 0,
    errors = 0
  while (i < text.length) {
    // A small hesitation after a mistake, followed by one guaranteed recovery
    // stroke. This also bounds work for packs that rewind the entire sentence.
    if (random() < profile.typo) {
      events.push({ id, at, wrong: true })
      if (++errors >= rules.maxErrors) break
      i = correctedIndex(rules.onError, text, i, heat.lang)
      at += 400 + random() * 340
    }
    events.push({ id, at, wrong: false })
    const wordBreak = text[i++] === ' ' ? 70 + random() * 90 : 0
    at += (paceScale(heat.lang) / speed) * (0.59 + 0.82 * random()) + wordBreak
  }
  return events
}

// An immutable pace plan per rival. Vary short bursts and longer surges independently.
// Neither the player’s position nor their speed is an input to this function.
export function planChase(
  id: string,
  heat: Heat,
  skill: Difficulty,
  random: () => number,
  lane: number,
  target: number = levels[skill],
): Strike[] {
  const { text, start, rules } = heat
  // Use a narrow spread for the field and a larger change *within*
  // a run. Fast and slow sections are fixed before the first keystroke.
  const pace = target * ((skill < 3 ? 1.014 : 1.049) - 0.023 * lane) * (0.95 + 0.1 * random())
  const phase = 2 * Math.PI * random()
  const zh = heat.lang === 'zh'
  const stride = (115 + random() * 95) / (zh ? 5 : 1)
  const bias = random() * 0.11 - 0.055
  const typo = (0.019 - 0.002 * skill) * (0.55 + random())
  const events: Strike[] = []
  const cursor = { index: 0, total: 0, errors: 0, misses: 0, streak: 0, surges: 0 }
  let at = start + 240 + random() * 440 + (zh ? 45000 / pace : 0)
  let burst = 1
  while (cursor.index < text.length && events.length < text.length * 3) {
    if (random() < typo) {
      events.push({ id, at, wrong: true })
      applyChaseKey(cursor, text, rules, true, heat.lang)
      at += 200 + random() * 280
    }
    const i = cursor.index
    events.push({ id, at, wrong: false })
    applyChaseKey(cursor, text, rules, false, heat.lang)
    if (!i || text[i] === ' ' || (zh && i % 3 === 0)) burst = 0.82 + random() * 0.36
    const push = Math.sin((2 * Math.PI * i) / stride + phase) * 0.28
    const finish = i > text.length * 0.9 ? 0.06 : 0
    const shape = 1 + push + bias * (1 - (2 * i) / text.length) + finish
    const pause = text[i] === ' ' && random() < 0.055 ? 90 + random() * 220 : 0
    at += ((paceScale(heat.lang) / pace) * (0.69 + random() * 0.62) * burst) / shape + pause
  }
  return events
}
