import { rulesFor, totalRounds, type Rules } from './rules.ts'
/**
 * Workshop V1. Only data crosses this boundary. No scripts, URLs, DOM fragments or
 * arbitrary settings in community packs. Both the browser and the host run this parser.
 */
export interface Pack {
  version: 1
  id: string
  title: string
  lang: 'en'
  lines: string[]
  rules?: Partial<Rules>
}

export const maxPackBytes = 32 * 1024

export function parsePack(raw: unknown): Pack {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('题库需要一个 JSON 对象')
  const obj = raw as Record<string, unknown>
  if (Object.keys(raw).some((k) => !['version', 'id', 'title', 'lang', 'lines', 'rules'].includes(k)))
    throw Error('题库中含有未支持的字段')
  if (obj.version !== 1 || obj.lang !== 'en') throw Error('仅支持版本 1 的英文题库')
  if (typeof obj.id !== 'string' || !/^[a-z][a-z0-9-]{1,39}$/.test(obj.id))
    throw Error('id 需要 2–40 位小写字母、数字或短横线，以字母开头')
  if (typeof obj.title !== 'string' || !/^[\p{L}0-9 ._-]{1,24}$/u.test(obj.title) || !obj.title.trim())
    throw Error('名称只能含中英文、数字、空格、短横线、下划线和点，最多 24 字')
  const rules = rulesFor(obj.rules)
  const chase = rules.format === 'chase'
  const low = chase ? 96 : 12
  const high = chase ? 1200 : 76
  if (!Array.isArray(obj.lines) || obj.lines.length < (chase ? 1 : 3) || obj.lines.length > 240)
    throw Error(chase ? '至少准备一篇长电文，最多 240 篇' : '请准备 3–240 句不同的英文电文')
  if (chase && new TextEncoder().encode(JSON.stringify(obj)).length > maxPackBytes)
    throw Error('题库不能超过 32 KB')
  const lines = obj.lines.map((line, i) => {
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
    return line.toLowerCase()
  })
  if (new Set(lines).size !== lines.length) throw Error('题库中有重复的句子')
  const min = chase ? 1 : totalRounds(rules.format, 8)
  if (lines.length < min) throw Error('此赛制至少需要 ' + min + ' 句电文')
  return {
    version: 1,
    id: obj.id,
    title: obj.title.trim(),
    lang: 'en',
    lines,
    ...(obj.rules ? { rules } : {}),
  }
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

// Each round draws without replacement from a different length band.
export function chooseLines(pack: Pack, count: number, rand: () => number) {
  const lines = pack.lines.slice().sort((a, b) => a.length - b.length)
  return Array.from({ length: count }, (_, i) => {
    const start = Math.floor((i * lines.length) / count)
    const end = Math.floor(((i + 1) * lines.length) / count)
    return lines[start + Math.floor(rand() * (end - start))]
  })
}

export function letter(key: string): string | null {
  return typeof key === 'string' && /^[A-Za-z ]$/.test(key) ? key.toLowerCase() : null
}
