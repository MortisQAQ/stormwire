import type { Rules } from './rules.ts'
import { paceScale, type Language } from './language.ts'

/** The only cursor mutation used by the authority, AI planner and prediction.
 * In the long course, a lamp comes back after every clean streak. An overload
 * costs a bounded amount of text without freezing input or eliminating anyone.
 */
export interface Cursor {
  index: number
  total: number
  errors: number
  misses: number
  streak: number
  surges: number
}
export const recoverAfter = 20
export const recovery = (lang: Language = 'en') => (lang === 'zh' ? 8 : recoverAfter)
export const rewindCap = 6

export function applyChaseKey(
  p: Cursor,
  text: string,
  rule: Rules,
  wrong: boolean,
  lang: Language = 'en',
) {
  if (!wrong) {
    p.index++
    p.total++
    p.streak++
    if (p.streak % recovery(lang) === 0 && p.errors) p.errors--
    return
  }
  p.streak = 0
  p.misses++
  if (++p.errors < rule.maxErrors) return
  p.surges++
  p.errors = 0
  if (rule.onError === 'retry') return
  if (lang === 'zh') {
    p.index = Math.max(0, p.index - (rule.onError === 'word' ? 2 : 4))
    return
  }
  // If the first letter of the next word trips the breaker, include the
  // preceding space. Choosing a whole line in a MOD never erases a long run.
  const from = text.lastIndexOf(' ', Math.max(0, p.index - 2)) + 1
  const back = rule.onError === 'line' ? 12 : Math.min(rewindCap, p.index - from)
  p.index = Math.max(0, p.index - back)
}

/** Gates are shared, absolute cursor offsets. They open once when the first
 * racer reaches them. Later rewinds never trigger the same elimination twice.
 */
export function courseGates(text: string, stages: number) {
  return Array.from({ length: stages }, (_, i) => {
    if (i === stages - 1) return text.length
    const target = Math.round((text.length * (i + 1)) / stages)
    const space = text.indexOf(' ', target - 1)
    return space === -1 ? target : space + 1
  })
}

export function courseLimit(text: string, easy: boolean, lang: Language = 'en') {
  return Math.max(45000, Math.ceil((text.length * paceScale(lang)) / (easy ? 14 : 28)) + 3000)
}
