/** One cursor step is one ASCII character or one BMP Han character.
 * Punctuation in Chinese copy is printed for the reader, never scored.
 * The validated alphabet makes all client and server offsets unambiguous. */
export type Language = 'en' | 'zh'
export type Marks = Record<number, string>
export const languageName = { en: '英文', zh: '中文' } as const
export const paceUnit = (lang: Language = 'en') => (lang === 'zh' ? '字/分' : 'WPM')
export const paceScale = (lang: Language = 'en') => (lang === 'zh' ? 60000 : 12000)
export const maxCommit = 32
export const chinesePassage =
  /^[〇\u3400-\u4dbf\u4e00-\u9fff]+(?:[，。！？、；：][〇\u3400-\u4dbf\u4e00-\u9fff]+)*[，。！？、；：]?$/u
const han = /^[〇\u3400-\u4dbf\u4e00-\u9fff]+$/u
const fullwidth: Record<string, string> = {
  ',': '，',
  '.': '。',
  '!': '！',
  '?': '？',
  ';': '；',
  ':': '：',
}
export function chineseCopy(line: string) {
  return line.replace(/[,.!?;:]/g, (c) => fullwidth[c])
}
export function passage(line: string, lang: Language): { text: string; marks?: Marks } {
  if (lang === 'en') return { text: line }
  let text = ''
  const marks: Marks = {}
  for (const c of line) {
    if (han.test(c)) text += c
    else marks[text.length - 1] = c
  }
  return { text, marks }
}

export function letter(key: string): string | null {
  return typeof key === 'string' && /^[A-Za-z ]$/.test(key) ? key.toLowerCase() : null
}

/** A commit can contain a word, a whole clause, or a single soft-key event.
 * Never split ASCII input, transliterate pinyin or accept arbitrary edits. */
export function committed(raw: unknown, lang: Language = 'en'): string | null {
  if (typeof raw !== 'string') return null
  if (lang !== 'zh') return letter(raw)
  if (raw.length > maxCommit * 2) return null
  const text = raw.replace(/[，。！？、；：,.!?;: 　]/gu, '')
  return text.length <= maxCommit && han.test(text) ? text : null
}

/** Credit the correct prefix plus at most one miss per candidate. Discard
 * any suffix after a mismatch, even if the miss rewinds the cursor. */
export function attempt(target: string, index: number, value: string) {
  let length = 0
  while (length < value.length && index + length < target.length) {
    if (value[length] !== target[index + length])
      return { keys: value.slice(0, length + 1), wrong: true }
    length++
  }
  return { keys: value.slice(0, length), wrong: false }
}
