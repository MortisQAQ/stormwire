import { ChaseDeck, chooseLines, randomSource, type Pack } from './pack.ts'
import { attempt, committed, paceScale, passage, type Language, type Marks } from './language.ts'
import { correctedIndex, rulesFor, quota, totalRounds, roundTime, type Rules } from './rules.ts'

import { applyChaseKey, courseGates, courseLimit } from './chase.ts'
import { planBot, planChase, isPace, presetFor, type Difficulty, type Strike } from './bots.ts'
export { difficulties, type Difficulty } from './bots.ts'
export type Phase = 'ready' | 'live' | 'break' | 'over'
export type Status = 'typing' | 'safe' | 'out'
export type Loss = '' | 'errors' | 'slow' | 'timeout' | 'leave'
export interface Entrant {
  id: string
  name: string
  bot: boolean
}
export interface Player extends Entrant {
  index: number
  errors: number
  status: Status
  loss: Loss
  place: number
  total: number
  misses: number
  streak: number
  surges: number
  elapsed: number
  touched: number
  outAt: number
  /** Frozen when the player misses a cut. The qualifying cursor can
   * continue forward, including while a spectator is watching. */
  cut?: { gap: number; tie?: 'misses' | 'time' | 'seat' }
}
export interface Snapshot {
  rules: Rules
  lang: Language
  marks?: Marks
  round: number
  rounds: number
  phase: Phase
  text: string
  start: number
  until: number
  cutoff: number
  order: string[]
  racers: Player[]
  now: number
  winner: string
  gates?: number[]
}
export const introMs = 2700
export const intermissionMs = 3000
export const botNames = [
  'Kestrel',
  'Orca',
  'Echo',
  'Anchor',
  'Flint',
  'Vega',
  'Reef',
  'Mako',
  'Drake',
  'Coral',
  'Atlas',
  'Delta',
  'Kite',
  'Finch',
  'Neptune',
  'Rook',
]

export function makeRoster(people: Entrant[], fill: boolean, seed: number): Entrant[] {
  const list = people.slice()
  if (fill) {
    const rand = randomSource(seed)
    const names = botNames.filter((n) => !list.some((p) => p.name === n))
    while (list.length < 8)
      list.push({
        id: 'ai-' + list.length,
        bot: true,
        name: names.splice(Math.floor(rand() * names.length), 1)[0],
      })
  }
  return list
}

export function ranking(s: Snapshot) {
  return s.racers.slice().sort((a, b) => {
    if (a.status === 'out' && b.status === 'out') return a.place - b.place
    if (a.status === 'out') return 1
    if (b.status === 'out') return -1
    if (a.status === 'safe' || b.status === 'safe') {
      if (a.status === b.status) return a.place - b.place
      return a.status === 'safe' ? -1 : 1
    }
    const missed = s.gates ? a.misses - b.misses : a.errors - b.errors
    return b.index - a.index || missed || a.touched - b.touched
  })
}

export function speed(p: Player, s: Snapshot) {
  const time =
    p.elapsed + (p.status === 'typing' && s.phase === 'live' ? Math.max(0, s.now - s.start) : 0)
  return time > 0 ? Math.round((p.total * paceScale(s.lang)) / Math.max(750, time)) : 0
}
// Preserve the public English helper used by existing tools.
export const wpm = speed
export function accuracy(p: Pick<Player, 'total' | 'misses'>) {
  if (!p.misses) return 100
  // Preserve a perfect score for a clean transmission, even on very long courses.
  return Math.min(99.9, Math.round((1000 * p.total) / (p.total + p.misses)) / 10)
}

/** Pure match engine. Monotonic time comes from the host, never from a network peer.
 * Inputs, scheduled AI keystrokes, and timeouts all go through the same state machine.
 */
export class Match {
  readonly s: Snapshot
  private readonly prompts: string[]
  private readonly rng: () => number
  private queue: Strike[] = []
  private cursor = 0
  private readonly skill: Difficulty
  private readonly pace?: number

  constructor(
    players: Entrant[],
    pack: Pack,
    skill: Difficulty,
    seed: number,
    at = 0,
    pace?: number,
    deck = new ChaseDeck(),
  ) {
    if (
      players.length < 2 ||
      players.length > 8 ||
      new Set(players.map((p) => p.id)).size !== players.length
    )
      throw Error('A race needs 2 to 8 unique players')
    this.rng = randomSource(seed)
    const rules = rulesFor(pack.rules)
    const rounds = totalRounds(rules.format, players.length)
    const chase = rules.format === 'chase'
    this.pace = chase && isPace(pace) ? pace : undefined
    this.skill = this.pace === undefined ? skill : presetFor(this.pace)
    this.prompts = chase ? [deck.draw(pack, this.rng)] : chooseLines(pack, rounds, this.rng)
    this.s = {
      lang: pack.lang,
      round: 0,
      rounds,
      rules,
      phase: 'ready',
      text: '',
      start: at,
      until: at,
      cutoff: 0,
      order: [],
      now: at,
      winner: '',
      ...(chase ? { gates: courseGates(passage(this.prompts[0], pack.lang).text, rounds) } : {}),
      racers: players.map((p) => ({
        ...p,
        index: 0,
        errors: 0,
        status: 'typing',
        loss: '',
        place: 0,
        total: 0,
        misses: 0,
        streak: 0,
        surges: 0,
        elapsed: 0,
        touched: 0,
        outAt: 0,
      })),
    }
    this.begin(at)
  }
  private living() {
    return this.s.racers.filter((p) => p.status !== 'out')
  }
  private begin(at: number) {
    const s = this.s
    const copy = passage(this.prompts[s.round++], s.lang)
    s.text = copy.text
    s.marks = copy.marks
    s.start = at + introMs
    s.phase = 'ready'
    s.until = s.start
    const active = this.living()
    s.cutoff = quota(s.rules.format, active.length)
    s.order = active.map((p) => p.id)
    s.rounds = s.round + totalRounds(s.rules.format, active.length) - 1
    this.queue = []
    this.cursor = 0
    let lane = 0
    for (const p of active) {
      Object.assign(p, { errors: 0, index: 0, status: 'typing', place: 0, touched: s.start })
      if (p.bot)
        this.queue.push(
          ...(s.gates
            ? planChase(p.id, s, this.skill, this.rng, lane++, this.pace)
            : planBot(p.id, s, this.skill, this.rng)),
        )
    }
    this.queue.sort((a, b) => a.at - b.at)
  }
  private stop(p: Player, at: number) {
    if (p.status === 'typing' && this.s.phase === 'live') p.elapsed += Math.max(0, at - this.s.start)
  }
  private remove(p: Player, reason: Loss, at: number) {
    if (p.status === 'out') return
    this.stop(p, at)
    p.place = this.living().length
    p.status = 'out'
    p.loss = reason
    p.outAt = this.s.round
  }
  private finish(at: number) {
    const s = this.s
    const alive = this.living()
    const sorted = ranking(s).filter((p) => p.status !== 'out')
    if (alive.length <= 1) {
      const champion = alive[0]
      if (champion) {
        this.stop(champion, at)
        champion.status = 'safe'
        champion.place = 1
        s.winner = champion.id
      }
      s.phase = 'over'
      s.until = at
      return
    }
    for (const [i, p] of sorted.entries()) {
      this.stop(p, at)
      p.place = i + 1
      p.status = 'safe'
    }
    s.phase = 'break'
    s.until = at + intermissionMs
  }
  private check(at: number) {
    const s = this.s
    const alive = this.living()
    if (alive.length <= 1) {
      this.finish(at)
      return
    }
    if (s.gates) {
      const lead = Math.max(...alive.map((p) => p.index))
      if (lead >= s.gates[s.round - 1]) this.cutCourse(at, false)
      return
    }
    if (s.phase === 'break') return
    if (alive.filter((p) => p.status === 'safe').length >= s.cutoff) {
      for (const p of ranking(s).reverse()) if (p.status === 'typing') this.remove(p, 'slow', at)
      this.finish(at)
    } else if (alive.length <= s.cutoff) this.finish(at)
  }
  private cutCourse(at: number, expired: boolean) {
    const s = this.s
    const standings = ranking(s).filter((p) => p.status !== 'out')
    const last = expired || s.round === s.gates!.length
    const keep = last ? (standings[0]?.index ? 1 : 0) : s.cutoff
    const boundary = standings[keep - 1]
    for (let i = standings.length - 1; i >= keep; i--) {
      const loser = standings[i]
      if (boundary) {
        const gap = boundary.index - loser.index
        loser.cut = gap
          ? { gap }
          : {
              gap,
              tie:
                boundary.misses !== loser.misses
                  ? 'misses'
                  : boundary.touched !== loser.touched
                    ? 'time'
                    : 'seat',
            }
      }
      this.remove(loser, expired ? 'timeout' : 'slow', at)
    }
    if (last) return this.finish(at)
    // A gate is a cut, not a restart. Preserve cursor, streaks, clock and bot queue.
    s.round++
    s.cutoff = quota('chase', s.cutoff)
  }
  private expire(at: number) {
    if (this.s.gates) return this.cutCourse(at, true)
    const s = this.s
    const order = ranking(s).filter((p) => p.status !== 'out')
    for (let i = order.length - 1; i >= 0; i--) {
      const p = order[i]
      if (i >= s.cutoff || !p.index) this.remove(p, 'timeout', at)
    }
    this.finish(at)
  }
  private strike(p: Player, wrong: boolean, at: number) {
    const s = this.s
    if (s.phase !== 'live' || p.status !== 'typing') return
    if (s.gates) {
      applyChaseKey(p, s.text, s.rules, wrong, s.lang)
      if (!wrong) p.touched = at
      this.check(at)
      return
    }
    if (wrong) {
      p.errors++
      p.misses++
      p.index = correctedIndex(s.rules.onError, s.text, p.index, s.lang)
      if (p.errors >= s.rules.maxErrors) this.remove(p, 'errors', at)
    } else {
      p.index++
      p.total++
      p.touched = at
      if (p.index === s.text.length) {
        this.stop(p, at)
        p.place = this.living().filter((q) => q.status === 'safe').length + 1
        p.status = 'safe'
      }
    }
    this.check(at)
  }
  advance(at: number) {
    const s = this.s
    if (!Number.isFinite(at) || at < s.now) return
    for (;;) {
      if (s.phase === 'over') break
      if (s.phase === 'live') {
        const next = this.queue[this.cursor]
        if (next && next.at <= at && next.at < s.until) {
          this.cursor++
          this.strike(
            s.racers.find((p) => p.id === next.id)!,
            next.wrong,
            next.at,
          )
          continue
        }
        if (at < s.until) break
        this.expire(s.until)
      } else if (at < s.until) break
      else if (s.phase === 'ready') {
        s.phase = 'live'
        s.until =
          s.start + (s.gates ? courseLimit(s.text, this.skill === 0, s.lang) : roundTime(s.text, s.lang))
      } else this.begin(s.until)
    }
    s.now = at
  }
  key(id: string, key: string, at: number, round: number): 'hit' | 'miss' | 'ignored' {
    const s = this.s
    const input = committed(key, s.lang)
    if (!input || at < s.now || !Number.isFinite(at)) return 'ignored'
    this.advance(at)
    const p = s.racers.find((p) => p.id === id)
    // Older in-flight inputs during a continuous course still belong to the same text.
    const sameText =
      s.round === round || (s.gates && Number.isInteger(round) && round >= 1 && round < s.round)
    if (!p || !sameText || s.phase !== 'live' || p.status !== 'typing') return 'ignored'
    // Evaluate a whole IME commit on one clock tick. Each character still
    // crosses its own gate, and no suffix can spill into the next heat.
    const { keys, wrong } = attempt(s.text, p.index, input)
    for (const c of keys) this.strike(p, s.text[p.index] !== c, at)
    return wrong ? 'miss' : 'hit'
  }
  drop(id: string, at: number) {
    this.advance(at)
    const p = this.s.racers.find((p) => p.id === id)
    if (!p || this.s.phase === 'over' || p.status === 'out') return
    this.remove(p, 'leave', this.s.now)
    // A finisher can disconnect before the rest of the field finishes.
    ranking(this.s)
      .filter((p) => p.status === 'safe')
      .forEach((p, i) => (p.place = i + 1))
    this.check(this.s.now)
  }
  // In a solo game, once the human is safe, run the remaining AI simulation to the
  // next meaningful event. No bot gets phantom points and no live match is sped up.
  skipAI() {
    const s = this.s
    if (s.phase !== 'live' || this.living().some((p) => !p.bot && p.status === 'typing')) return
    while (s.phase === 'live') this.advance(Math.min(s.until, this.queue[this.cursor]?.at ?? s.until))
  }
}
