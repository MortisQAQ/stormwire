import type { Player, Snapshot } from '../core/match.ts'
import type { GameEvent } from '../mods/api.ts'

import { berth, panFor } from '../art/line.ts'

/** Consume transitions, including changes between the last key and the results.
 * The same path handles solo state and coalesced network snapshots. Only a few
 * rival keystrokes are audible at a time, but every dropout gets its own cue.
 */
export class RaceSignals {
  private out = new Set<string>()
  private totals = new Map<string, number>()
  private stage = 1
  private led = 0
  private lastPass = -10000
  private lastKeys = -10000
  private surges = 0
  private previous = 0
  private previousTotal = 0

  update(s: Snapshot, me: Player, emit: (event: GameEvent) => void, screen: string) {
    const selfSeat = s.racers.findIndex((p) => p.id === me.id)
    const alive = s.racers.filter((p) => p.status !== 'out')
    const audible = screen === 'live' || screen === 'watch'
    const justRacing = !this.out.has(me.id)
    let serial = 0
    let closest = Infinity,
      nearest = 0
    for (const [i, p] of s.racers.entries()) {
      if (p.status === 'out' && !this.out.has(p.id)) {
        this.out.add(p.id)
        const self = p.id === me.id
        if (self || audible || justRacing) {
          emit({
            type: 'eliminated',
            id: p.id,
            name: p.name,
            self,
            pan: self ? 0 : panFor(berth(i, selfSeat)),
            delay: serial++ * 0.235,
          })
        }
      }
      const past = this.totals.get(p.id) ?? 0
      this.totals.set(p.id, p.total)
      if (p.id === me.id || p.status !== 'typing' || p.total <= past) continue
      const gap = Math.abs(me.index - p.index)
      if (gap < closest) {
        closest = gap
        nearest = panFor(berth(i, selfSeat))
      }
    }
    if (s.gates && s.round > this.stage) {
      this.stage = s.round
      if (audible) emit({ type: 'checkpoint', stage: s.round, left: alive.length })
    }
    if (me.surges > this.surges) {
      this.surges = me.surges
      const credited = me.total - this.previousTotal
      emit({ type: 'overload', rewind: Math.max(0, this.previous + credited - me.index) })
    }
    this.previous = me.index
    this.previousTotal = me.total
    if (!audible || s.phase !== 'live') return
    if (closest < 48 && s.now - this.lastKeys >= 72) {
      emit({ type: 'rival', pan: nearest, distance: closest })
      this.lastKeys = s.now
    }
    if (!s.gates || me.status !== 'typing' || me.index < (s.lang === 'zh' ? 4 : 12)) return
    const gap = me.index - Math.max(...alive.filter((p) => p.id !== me.id).map((p) => p.index))
    // Two-character hysteresis avoids a chirp for every alternated stroke.
    if (Math.abs(gap) < 2) return
    const sign = Math.sign(gap)
    if (this.led && this.led !== sign && s.now - this.lastPass > 2100) {
      this.lastPass = s.now
      emit({ type: 'lead', ahead: gap > 0 })
    }
    this.led = sign
  }
}
