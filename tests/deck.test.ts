import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ChaseDeck, parsePack, randomSource } from '../src/core/pack.ts'
import { passage } from '../src/core/language.ts'
import { wrapRows, quickChoice, quickPacks } from '../src/client/course.ts'
import { PlaySession, initialState } from '../src/client/session.ts'
import { Match } from '../src/core/match.ts'
import { people } from './support.ts'

function builtIn(id: string) {
  const pack = parsePack(
    JSON.parse(readFileSync(new URL('../src/packs/' + id + '.json', import.meta.url), 'utf8')),
  )
  assert.equal(pack.id, id)
  return pack
}

test('all menu combinations point to real packs, with distinct length bands and original spelling intact', () => {
  for (const lang of ['en', 'zh'] as const) {
    const seen = new Set<string>()
    for (const theme of ['fun', 'sea'] as const) {
      const ids = quickPacks[theme][lang]
      let longest = 0
      for (const [i, id] of ids.entries()) {
        const pack = builtIn(id)
        assert.equal(pack.lang, lang)
        assert.equal(pack.rules?.format, 'chase')
        assert.deepEqual(quickChoice(pack), { theme, index: i, lengths: ids })
        const lengths = pack.lines.map((line) => {
          const { text } = passage(line, lang)
          assert.ok(!seen.has(text), 'duplicate in ' + id)
          seen.add(text)
          return text.length
        })
        assert.ok(Math.min(...lengths) > longest)
        longest = Math.max(...lengths)
      }
    }
  }
  const en = builtIn('odd')
  assert.ok(en.lines.some((line) => line.includes('the the extra word')))
  const zh = builtIn('zh-odd')
  assert.ok(zh.lines.some((line) => line.includes('欢迎光淋')))
  assert.equal(quickChoice({ ...en, id: 'custom' }).theme, undefined)
})

test('typescripts fit the paper and the accepted rows cover every character exactly once', () => {
  for (const lang of ['en', 'zh'] as const) {
    const ids = [...quickPacks.fun[lang], ...quickPacks.sea[lang]]
    const lines = ids.flatMap((id) => builtIn(id).lines)
    if (lang === 'zh') lines.push('雨，'.repeat(45))
    for (const line of lines) {
      const { text, marks } = passage(line, lang)
      for (const width of marks ? [12, 17, 20] : [22, 28, 37]) {
        const rows = wrapRows(text, width, marks)
        let cursor = 0
        for (const { start, text: part } of rows) {
          assert.equal(start, cursor)
          const end = start + part.length
          assert.ok(start < end && end <= text.length)
          assert.equal(part, text.slice(start, end))
          if (!marks && end !== text.length) assert.equal(text[end - 1], ' ')
          let units = 0
          for (let i = start; i < end; i++) units += marks?.[i] ? 1.5 : 1
          assert.ok(units <= width)
          cursor = end
        }
        assert.equal(cursor, text.length)
      }
    }
  }
})

test('the long sheet fits the next three lines without splitting an English word', () => {
  const text =
    'we heard them knock three times below us in the middle of a very long night and we heard them again before the lights went out'
  const rows = wrapRows(text, 28)
  assert.equal(rows[0].text, 'we heard them knock three ')
  assert.ok(rows[1].text.startsWith('times below us'))
  assert.ok(
    rows
      .slice(0, 4)
      .map((r) => r.text)
      .join('').length >= 95,
  )
})

test('a Chinese clause keeps its punctuation and a word near the right edge can move intact', () => {
  const { text, marks } = passage(
    '雨下得很大，街角那家伞店把欢迎光临写成了欢迎光淋。我踩着水进去。',
    'zh',
  )
  const full = wrapRows(text, 17, marks)
  assert.ok(full[0].text.endsWith('欢迎光临'))
  assert.equal(full[1].start, 16)
  const shorter = wrapRows(text, 16, marks)
  if (typeof Intl.Segmenter === 'function' && Intl.Segmenter.supportedLocalesOf('zh-CN').length)
    assert.ok(shorter[1].text.startsWith('光临'))
})

test('each chase deck exhausts every passage and avoids repeats at the seam, even on a fixed seed', () => {
  const pack = builtIn('zh-odd')
  const original = structuredClone(pack)
  const draw = new ChaseDeck()
  const identical = structuredClone(pack)
  const single = { ...pack, lines: pack.lines.slice(0, 1) }
  const pair = { ...pack, lines: pack.lines.slice(0, 2) }
  for (const p of [pack, single, pair]) {
    const n = p.lines.length
    let last = ''
    for (let i = 0; i < 16; i++) {
      const round = new Set<string>()
      for (let j = 0; j < n; j++) {
        const rand = i % 2 ? randomSource(1) : randomSource(437 + i * j)
        const line = draw.draw(p, rand)
        if (n > 1) assert.notEqual(last, line)
        round.add(line)
        last = line
      }
      assert.deepEqual(round, new Set(p.lines))
    }
  }
  assert.deepEqual(pack, original)
  const first = new Match(people(2), pack, 1, 3)
  const room = new Match(people(2), identical, 1, 3, 0, undefined, draw)
  assert.equal(room.s.text, first.s.text)
})

test('solo draws carry over between matches and remain independent after switching packs', () => {
  let state = initialState()
  const session = new PlaySession({ update: (s) => (state = s), effect: () => {}, notice: assert.fail })
  const packs = [builtIn('odd-short'), builtIn('zh-odd-short')]
  const lines = packs.map(() => new Set<string>())
  for (let i = 0; i < packs[0].lines.length; i++) {
    for (const [j, pack] of packs.entries()) {
      session.startSolo(pack, 1, 5, 0)
      assert.ok(!lines[j].has(state.match!.text))
      lines[j].add(state.match!.text)
      session.exit()
    }
  }
  assert.equal(lines[0].size, packs[0].lines.length)
})
