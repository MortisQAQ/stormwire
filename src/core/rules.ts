import { paceScale, type Language } from './language.ts'

/** Pure, deterministic rule presets. Both browser and server import this file.
 * To add a format, implement one cutoff function and cover every roster size in tests.
 * A format always eliminates at least one station and leaves at least one qualifier.
 */
export const formats = {
  knockout: { name: '减半淘汰', cutoff: (n: number) => Math.ceil(n / 2) },
  chase: { name: '长波追逐', cutoff: (n: number) => (n <= 3 ? n - 1 : n - 2) },
  attrition: { name: '末位淘汰', cutoff: (n: number) => n - 1 },
}
export type Format = keyof typeof formats
export const corrections = {
  retry: { name: '原位重试', index: (_text: string, i: number) => i },
  word: { name: '重打单词', index: (text: string, i: number) => text.lastIndexOf(' ', i - 1) + 1 },
  line: { name: '整句回卷', index: () => 0 },
}
export type Correction = keyof typeof corrections

export interface Rules {
  format: Format
  onError: Correction
  maxErrors: number
}
export const defaults: Readonly<Rules> = Object.freeze({
  format: 'knockout',
  onError: 'retry',
  maxErrors: 3,
})
export function rulesFor(raw: unknown): Rules {
  if (raw === undefined) return { ...defaults }
  if (!raw || Array.isArray(raw) || typeof raw !== 'object') throw Error('规则包需要一个对象')
  const fields = raw as Record<string, unknown>
  if (Object.keys(fields).some((k) => !Object.hasOwn(defaults, k))) throw Error('未知的赛制选项')
  const { format, onError, maxErrors } = { ...defaults, ...fields }
  if (typeof format !== 'string' || !Object.hasOwn(formats, format)) throw Error('未知的淘汰规则')
  if (typeof onError !== 'string' || !Object.hasOwn(corrections, onError))
    throw Error('未知的错键处理方式')
  if (!Number.isInteger(maxErrors) || maxErrors < 1 || maxErrors > 5)
    throw Error('断讯阈值需要 1–5 之间的整数')
  return { format, onError, maxErrors }
}
export function quota(format: Format, n: number) {
  const cut = formats[format].cutoff(n)
  if (!Number.isInteger(cut) || cut < 1 || cut >= n) throw Error('Invalid cutoff for ' + format)
  return cut
}
export function totalRounds(format: Format, n: number) {
  let rounds = 0
  while (n > 1) {
    n = quota(format, n)
    rounds++
  }
  return rounds
}
export function correctedIndex(
  rule: Correction,
  text: string,
  index: number,
  lang: Language = 'en',
): number {
  if (lang === 'zh' && rule === 'word') return Math.max(0, index - 2)
  return corrections[rule].index(text, index)
}
export function roundTime(text: string, lang: Language = 'en') {
  return Math.max(23000, Math.round((text.length * paceScale(lang)) / 13) + 3000)
}
export function correctionName(rule: Correction, lang: Language = 'en') {
  return lang === 'zh' && rule === 'word' ? '回退至多 2 字' : corrections[rule].name
}
export function ruleSummary(rule: Rules, lang: Language = 'en') {
  if (rule.format === 'chase') {
    const consequence = {
      retry: '原位补打',
      word: lang === 'zh' ? '回退至多 2 字' : '回退至多 6 字',
      line: lang === 'zh' ? '回退至多 4 字' : '回退至多 12 字',
    }
    return '长波追逐 · ' + rule.maxErrors + ' 格信号 · ' + consequence[rule.onError]
  }
  return (
    formats[rule.format].name +
    ' · ' +
    rule.maxErrors +
    ' 次失误断讯 · ' +
    correctionName(rule.onError, lang)
  )
}
