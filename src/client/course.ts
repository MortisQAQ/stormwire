import { ranking, type Snapshot, type Player } from '../core/match.ts'
import type { Pack } from '../core/pack.ts'

/** The pack parser guarantees a nonempty list of ASCII passages. */
export function passageLengths(pack: Pack) {
  const sizes = pack.lines.map((line) => line.length)
  const min = Math.min(...sizes)
  const max = Math.max(...sizes)
  const average = Math.round(sizes.reduce((sum, size) => sum + size, 0) / sizes.length)
  return { average, range: min === max ? String(min) : min + '–' + max }
}

/** Split on actual spaces, including the space at the end of a row in its
 * input range. Cursor offsets always refer to the unmodified passage. */
export function wrapRows(text: string, width: number) {
  const rows: { start: number; text: string }[] = []
  let start = 0
  while (start < text.length) {
    const limit = start + width
    const space = text.lastIndexOf(' ', limit - 1)
    const end = limit >= text.length ? text.length : space >= start ? space + 1 : limit
    rows.push({ start, text: text.slice(start, end) })
    start = end
  }
  return rows
}

/** Presentation only. Use the official tie-breaker and signal real gaps,
 * including exact ties. Never feed moment-to-moment pressure back into AI. */
export function raceView(s: Snapshot, p: Player) {
  const ordered = ranking(s)
  const alive = ordered.filter((r) => r.status !== 'out')
  const rank = alive.findIndex((r) => r.id === p.id) + 1
  const lead = alive[0]
  const gate = s.gates![s.round - 1]
  const left = Math.max(0, gate - lead.index)
  const danger = rank > s.cutoff
  // If outside the cut, target the last qualifier. Leaders defend their
  // lead. Everyone else can chase the station immediately ahead.
  const rival = alive[danger ? s.cutoff - 1 : rank === 1 ? 1 : rank - 2]
  const gap = rival ? p.index - rival.index : 0
  const threatened = rank === s.cutoff && !!alive[s.cutoff] && p.index - alive[s.cutoff].index <= 5
  const close = !!rival && Math.abs(gap) < 8 && lead.index >= 10
  const pressure =
    s.phase === 'ready'
      ? 0
      : Math.max(
          s.cutoff === 1 ? 0.65 : 0.1,
          close ? 0.4 : 0,
          danger && lead.index > 10 ? 0.6 : 0,
          1 - Math.min(left / 45, 1),
          p.errors === s.rules.maxErrors - 1 && p.errors ? 0.55 : 0,
        )
  return { ordered, alive, rank, lead, left, danger, rival, gap, threatened, close, pressure }
}
export type RaceView = ReturnType<typeof raceView>
