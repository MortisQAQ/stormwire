import { rulesFor, totalRounds, type Rules } from './rules.ts'
import { chineseCopy, chinesePassage, passage, type Language } from './language.ts'
export { letter } from './language.ts'
/**
 * Workshop V1. Only data crosses this boundary. No scripts, URLs, DOM fragments or
 * arbitrary settings in community packs. Both the browser and the host run this parser.
 */
export interface Pack {
  version: 1
  id: string
  title: string
  lang: Language
  lines: string[]
  rules?: Partial<Rules>
}

export const maxPackBytes = 32 * 1024

export function parsePack(raw: unknown): Pack {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('题库需要一个 JSON 对象')
  const obj = raw as Record<string, unknown>
  if (Object.keys(raw).some((k) => !['version', 'id', 'title', 'lang', 'lines', 'rules'].includes(k)))
    throw Error('题库中含有未支持的字段')
  if (obj.version !== 1 || (obj.lang !== 'en' && obj.lang !== 'zh'))
    throw Error('仅支持版本 1 的英文或中文题库')
  const lang = obj.lang
  if (typeof obj.id !== 'string' || !/^[a-z][a-z0-9-]{1,39}$/.test(obj.id))
    throw Error('id 需要 2–40 位小写字母、数字或短横线，以字母开头')
  if (typeof obj.title !== 'string' || !/^[\p{L}0-9 ._-]{1,24}$/u.test(obj.title) || !obj.title.trim())
    throw Error('名称只能含中英文、数字、空格、短横线、下划线和点，最多 24 字')
  const rules = rulesFor(obj.rules)
  const chase = rules.format === 'chase'
  const [low, high] = sizeLimits(lang, chase)
  if (!Array.isArray(obj.lines) || obj.lines.length < (chase ? 1 : 3) || obj.lines.length > 240)
    throw Error(chase ? '至少准备一篇长电文，最多 240 篇' : '请准备 3–240 句不同的电文')
  if (new TextEncoder().encode(JSON.stringify(obj)).length > maxPackBytes)
    throw Error('题库不能超过 32 KB')
  const seen = new Set<string>()
  const lines = obj.lines.map((line, i) => {
    if (lang === 'zh') {
      const copy = typeof line === 'string' ? chineseCopy(line) : ''
      if (!chinesePassage.test(copy))
        throw Error('第 ' + (i + 1) + ' 段请用汉字和常用标点，不要加空格或数字')
      const { text } = passage(copy, lang)
      if (text.length < low || text.length > high)
        throw Error('第 ' + (i + 1) + ' 段需要 ' + low + '–' + high + ' 个汉字，标点不计')
      seen.add(text)
      return copy
    }
    if (
      typeof line !== 'string' ||
      line.length < low ||
      line.length > high ||
      !/^[a-zA-Z]+(?: [a-zA-Z]+)+$/.test(line) ||
      line.split(' ').some((word) => word.length > 16)
    )
      throw Error(
        '第 ' + (i + 1) + ' 段需要 ' + low + '–' + high + ' 个英文字母或空格，每个单词最多 16 字母',
      )
    seen.add(line.toLowerCase())
    return line.toLowerCase()
  })
  if (seen.size !== lines.length) throw Error('题库中有重复的句子')
  const min = chase ? 1 : totalRounds(rules.format, 8)
  if (lines.length < min) throw Error('此赛制至少需要 ' + min + ' 句电文')
  const pack: Pack = {
    version: 1,
    id: obj.id,
    title: obj.title.trim(),
    lang,
    lines,
    ...(obj.rules ? { rules } : {}),
  }
  if (lang === 'zh' && new TextEncoder().encode(JSON.stringify(pack)).length > maxPackBytes)
    throw Error('题库不能超过 32 KB')
  return pack
}

export function sizeLimits(lang: Language, chase: boolean): [number, number] {
  if (lang === 'zh') return chase ? [24, 480] : [4, 36]
  return chase ? [96, 1200] : [12, 76]
}

export function parsePackFile(content: string) {
  if (new TextEncoder().encode(content).length > maxPackBytes) throw Error('题库不能超过 32 KB')
  let data: unknown
  try {
    data = JSON.parse(content.replace(/^\uFEFF/, ''))
  } catch {
    throw Error('无法读取题库，请检查 JSON 格式')
  }
  return parsePack(data)
}

export function randomSource(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A solo session or a room keeps its own draw history. Remove one entry
 * per match. At a cycle boundary every entry but the last one is eligible. */
export class ChaseDeck {
  private draws = new WeakMap<Pack, { left: string[]; last?: string }>()
  draw(pack: Pack, rand: () => number): string {
    const draw = this.draws.get(pack) ?? { left: [] as string[] }
    if (!draw.left.length) {
      draw.left = [...pack.lines]
      this.draws.set(pack, draw)
    }
    const skip = draw.left.length > 1 && draw.last ? draw.left.indexOf(draw.last) : -1
    const i = Math.floor(rand() * (draw.left.length - (skip >= 0 ? 1 : 0)))
    draw.last = draw.left.splice(skip >= 0 && i >= skip ? i + 1 : i, 1)[0]
    return draw.last
  }
}

// Each round draws without replacement from a different length band.
export function chooseLines(pack: Pack, count: number, rand: () => number) {
  const lines = pack.lines
    .map((line) => ({ line, length: passage(line, pack.lang).text.length }))
    .sort((a, b) => a.length - b.length)
  return Array.from({ length: count }, (_, i) => {
    const start = Math.floor((i * lines.length) / count)
    const end = Math.floor(((i + 1) * lines.length) / count)
    return lines[start + Math.floor(rand() * (end - start))].line
  })
}
