import { ranking, type Snapshot, type Player } from '../core/match.ts'
import type { Pack } from '../core/pack.ts'
import { passage, type Marks } from '../core/language.ts'

export const themes = ['fun', 'sea'] as const
export type Theme = (typeof themes)[number]
export const quickPacks = {
  fun: {
    en: ['odd-short', 'odd', 'odd-long'],
    zh: ['zh-odd-short', 'zh-odd', 'zh-odd-long'],
  },
  sea: {
    en: ['knocks', 'sounding', 'ballast'],
    zh: ['zh-knocks', 'zh-sounding', 'zh-ballast'],
  },
}

export function quickChoice(pack: Pack) {
  const theme = themes.find((t) => quickPacks[t][pack.lang].includes(pack.id))
  const lengths = quickPacks[theme ?? 'fun'][pack.lang]
  return { theme, lengths, index: theme ? lengths.indexOf(pack.id) : 1 }
}

/** Punctuation printed in advance is excluded from all race distances. */
export function passageLengths(pack: Pack) {
  const sizes = pack.lines.map((line) => passage(line, pack.lang).text.length)
  const min = Math.min(...sizes)
  const max = Math.max(...sizes)
  const average = Math.round(sizes.reduce((sum, size) => sum + size, 0) / sizes.length)
  return { average, range: min === max ? String(min) : min + '–' + max }
}

let hanWords: Intl.Segmenter | undefined

/** Split on actual spaces, including the space at the end of a row in its
 * input range. Cursor offsets always refer to the unmodified passage. */
export function wrapRows(text: string, width: number, marks?: Marks) {
  const rows: { start: number; text: string }[] = []
  // Word boundaries are a local reading aid. Never insert spaces into the
  // scored string or make a browser dictionary a condition for playing.
  if (marks && !hanWords && typeof Intl.Segmenter === 'function') {
    hanWords = new Intl.Segmenter('zh-CN', { granularity: 'word' })
  }
  const words = marks ? hanWords?.segment(text) : undefined
  let start = 0
  while (start < text.length) {
    if (marks) {
      let end = start,
        units = 0,
        clause = start
      while (end < text.length) {
        const cells = marks[end] ? 1.5 : 1
        if (units + cells > width && end > start) break
        units += cells
        if (marks[end] && units >= width * 0.72) clause = end + 1
        end++
      }
      if (end < text.length) {
        if (clause > start) end = clause
        else {
          const word = words?.containing(end)?.index ?? end
          if (word - start >= width * 0.72) end = word
        }
      }
      rows.push({ start, text: text.slice(start, end) })
      start = end
      continue
    }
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
  const zh = s.lang === 'zh'
  const nearGate = left <= (zh ? 7 : 25)
  const approaching = left <= (zh ? 12 : 45)
  const underway = lead.index >= (zh ? 3 : 10)
  const threatened =
    rank === s.cutoff && !!alive[s.cutoff] && p.index - alive[s.cutoff].index <= (zh ? 2 : 5)
  const close = !!rival && Math.abs(gap) < (zh ? 3 : 8) && underway
  const pressure =
    s.phase === 'ready'
      ? 0
      : Math.max(
          s.cutoff === 1 ? 0.65 : 0.1,
          close ? 0.4 : 0,
          danger && underway ? 0.6 : 0,
          1 - Math.min(left / (zh ? 10 : 45), 1),
          p.errors === s.rules.maxErrors - 1 && p.errors ? 0.55 : 0,
        )
  return {
    ordered,
    alive,
    rank,
    lead,
    left,
    nearGate,
    approaching,
    underway,
    danger,
    rival,
    gap,
    threatened,
    close,
    pressure,
  }
}
export type RaceView = ReturnType<typeof raceView>
