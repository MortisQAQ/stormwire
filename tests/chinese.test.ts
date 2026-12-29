import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, speed, accuracy, introMs } from '../src/core/match.ts'
import { committed, maxCommit, passage } from '../src/core/language.ts'
import { parsePack, parsePackFile, randomSource } from '../src/core/pack.ts'
import { planChase } from '../src/core/bots.ts'
import { courseLimit } from '../src/core/chase.ts'
import { roundTime } from '../src/core/rules.ts'
import { echo, PlaySession, initialState, type PresentationEvent } from '../src/client/session.ts'
import { quickPacks, wrapRows, passageLengths } from '../src/client/course.ts'
import { people, standard } from './support.ts'
import short from '../src/packs/zh-knocks.json'
import normal from '../src/packs/zh-sounding.json'
import long from '../src/packs/zh-ballast.json'
import schema from '../schema/pack.v1.schema.json'

const phrases = {
  version: 1,
  id: 'tide-notes',
  lang: 'zh',
  title: '码头日记',
  lines: ['海风停了。', '码头有人招手。', '船已经到了。'],
}
const race = (n = 8) => {
  const m = new Match(people(n), parsePack(normal), 1, 814)
  m.advance(m.s.start)
  return m
}

test('all three Chinese lengths preserve printable marks but count only the keys players need', () => {
  const pattern = new RegExp(schema.then.then.properties.lines.items.pattern, 'u')
  for (const [i, source] of [short, normal, long].entries()) {
    const pack = parsePackFile(JSON.stringify(source))
    assert.equal(pack.id, quickPacks.sea.zh[i])
    assert.equal(pack.lang, 'zh')
    assert.deepEqual(parsePackFile(JSON.stringify(pack, null, 2)), pack)
    const sizes = passageLengths(pack)
    const counts = []
    for (const line of pack.lines) {
      assert.ok(pattern.test(line))
      const { text, marks } = passage(line, pack.lang)
      assert.ok(marks)
      assert.match(text, /^[\u4e00-\u9fff]+$/u)
      assert.equal(Array.from(text, (c, index) => c + (marks[index] ?? '')).join(''), line)
      counts.push(text.length)
      for (const width of [12, 16, 20]) {
        const rows = wrapRows(text, width, marks)
        assert.equal(rows.map((r) => r.text).join(''), text)
        for (const r of rows) {
          assert.equal(text.slice(r.start, r.start + r.text.length), r.text)
          const cells = Array.from(r.text, (_, j) => (marks[r.start + j] ? 1.5 : 1)).reduce<number>(
            (a, b) => a + b,
            0,
          )
          assert.ok(cells <= width)
        }
      }
    }
    assert.equal(sizes.average, Math.round(counts.reduce((a, b) => a + b, 0) / counts.length))
  }
})
test('custom Chinese packs validate normalized distances, marks, uniqueness and byte limits', () => {
  const pattern = new RegExp(schema.else.allOf[0].then.properties.lines.items.pattern, 'u')
  assert.ok(phrases.lines.every((s) => pattern.test(s)))
  const pack = parsePack({ ...phrases, lines: ['海风停了.', ...phrases.lines.slice(1)] })
  assert.equal(pack.lines[0], '海风停了。')
  for (const line of [
    '有雨。',
    '中文text',
    '海风停了。。',
    '海风 停了',
    ' 水面平静',
    '水面平静\n',
    '一'.repeat(37),
    '🌊平静海面',
    '平静\u200b海面',
    '海面很平静<',
    '海面很平静１',
    '海面很平静𠀀',
  ]) {
    assert.throws(() => parsePack({ ...phrases, lines: [line, ...phrases.lines.slice(1)] }))
    assert.equal(pattern.test(line), false)
  }
  assert.throws(() => parsePack({ ...phrases, lines: [...phrases.lines, '海，风停了！'] }), /重复/)
  assert.throws(() => parsePack({ ...short, lines: ['声。'.repeat(23)] }))
  assert.throws(() => parsePack({ ...short, lines: ['声'.repeat(481)] }))
  assert.throws(() => parsePack({ ...short, lines: Array(24).fill('音'.repeat(480)) }), /32 KB/)
  assert.throws(() => parsePack({ ...phrases, lang: 'en' }))
  assert.throws(() => parsePack({ ...standard, lang: 'zh' }))
})

test('composition accepts only bounded Han candidates and never promotes raw pinyin or English bulk input', () => {
  for (const value of [
    null,
    {},
    '',
    'shui',
    '船x',
    ' ',
    '。',
    '８',
    '👍',
    '山\n海',
    '山'.repeat(maxCommit + 1),
  ])
    assert.equal(committed(value, 'zh'), null)
  assert.equal(committed('海风,停了。', 'zh'), '海风停了')
  assert.equal(committed('〇㐀灣', 'zh'), '〇㐀灣')
  assert.equal(committed('AA', 'en'), null)
  assert.equal(committed('中', 'en'), null)
  assert.equal(committed('A', 'en'), 'a')
})

test('an IME commit advances to the first error only and reconciles identically in prediction', () => {
  const m = race(),
    s = m.s,
    a = s.racers[0]
  const copy = structuredClone(s),
    b = copy.racers[0]
  const step = (input: string) => {
    echo(copy, b, input)
    const outcome = m.key(a.id, input, s.now + 600, 1)
    for (const k of ['index', 'total', 'misses', 'errors', 'surges', 'streak'] as const)
      assert.equal(a[k], b[k], k)
    return outcome
  }
  assert.equal(step(s.text.slice(0, 4) + '錯誤選詞'), 'miss')
  assert.deepEqual([a.index, a.misses, a.errors, a.total], [4, 1, 1, 4])
  assert.equal(step('，'), 'ignored')
  assert.equal(step('pinyin'), 'ignored')
  assert.equal(step(s.text.slice(4, 12)), 'hit')
  assert.equal(a.errors, 0)
  step('錯字')
  step('錯字')
  step(s.text.slice(12, 15) + '錯字')
  assert.deepEqual([a.index, a.misses, a.errors, a.total, a.surges], [13, 4, 0, 15, 1])
  assert.equal(accuracy(a), 78.9)
})

test('a single phrase can pass gates without losing credit or leaking to a later round', () => {
  const m = new Match(people(8), parsePack(short), 1, 4)
  const { s } = m
  assert.equal(m.key('0', s.text[0], s.start - 1, 1), 'ignored')
  const end = s.gates![2] + 1
  assert.equal(m.key('0', s.text.slice(0, end), s.start + 12000, 1), 'hit')
  assert.equal(s.round, 4)
  assert.equal(s.racers.filter((r) => r.status === 'typing').length, 2)
  assert.equal(s.racers[0].index, end)
  assert.equal(m.key('0', s.text.slice(end) + '多余内容', s.start + 30000, 1), 'hit')
  assert.equal(s.phase, 'over')
  assert.equal(s.winner, '0')
  assert.equal(s.racers[0].total, s.text.length)
  assert.equal(speed(s.racers[0], s), s.text.length * 2)
  const k = new Match(people(4), parsePack(phrases), 1, 5)
  const line = k.s.text
  k.key('0', line + '新一轮', k.s.start + 6000, 1)
  assert.equal(k.s.racers[0].total, line.length)
  assert.equal(k.s.racers[0].status, 'safe')
  assert.equal(k.key('0', '重', k.s.now + 4, 1), 'ignored')
})

test('AI pace, clocks and rates use Han characters per minute instead of five-character words', () => {
  const m = race(),
    s = m.s
  const plan = planChase('bot', s, 2, randomSource(54), 0, 72)
  const rate = (60000 * s.text.length) / (plan.at(-1)!.at - s.start)
  assert.ok(rate > 58 && rate < 86, 'bot rate ' + rate)
  assert.equal(s.until - s.start, courseLimit(s.text, false, 'zh'))
  assert.ok(courseLimit(s.text, false, 'zh') > courseLimit(s.text, false) * 3)
  assert.ok(roundTime(s.text, 'zh') > roundTime(s.text) * 4)
  m.key('0', s.text.slice(0, 12), s.start + 10000, 1)
  assert.equal(speed(s.racers[0], s), 72)
})

test('solo IME pre-roll, pause and phrase effects respect the session clock and discard the unused suffix', () => {
  let state = initialState()
  const events: PresentationEvent[] = []
  const session = new PlaySession({
    update: (s) => (state = s),
    effect: (e) => events.push(e),
    notice: assert.fail,
  })
  session.startSolo(parsePack(normal), 0, 31, 0)
  const text = state.match!.text
  session.strike(text.slice(0, 2), 50)
  assert.equal(state.match!.racers[0].index, 0)
  session.tick(introMs)
  session.pause(introMs + 15)
  session.strike(text.slice(0, 2), introMs + 100)
  assert.equal(state.match!.racers[0].index, 0)
  session.resume(introMs + 120)
  session.strike(text.slice(0, 4) + '錯别字', introMs + 200)
  assert.deepEqual(
    events.filter((e) => e.type === 'key'),
    [{ type: 'key', key: text.slice(0, 4) + '錯', wrong: true }],
  )
  assert.equal(state.match!.racers[0].index, 4)
  assert.deepEqual(state.misprint, { index: 4, key: '錯' })
  session.strike('錯', introMs + 300)
  session.strike(text.slice(4, 6) + '錯', introMs + 400)
  assert.equal(state.misprint, undefined, 'do not print the error at the rewound cursor')
  assert.deepEqual(
    events.find((e) => e.type === 'overload'),
    { type: 'overload', rewind: 2 },
  )
})
