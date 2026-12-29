import test from 'node:test'
import assert from 'node:assert/strict'
import {
  chooseLines,
  letter,
  maxPackBytes,
  parsePack,
  parsePackFile,
  randomSource,
} from '../src/core/pack.ts'
import {
  correctedIndex,
  defaults,
  formats,
  quota,
  rulesFor,
  totalRounds,
  type Format,
} from '../src/core/rules.ts'
import { standard } from './support.ts'
import cold from '../examples/cold-front.json'
import shop from '../examples/paper-shop.json'
import orbit from '../src/packs/orbit.json'

test('English mode accepts only a single letter or space', () => {
  for (const good of ['x', 'K', ' ']) assert.equal(letter(good), good.toLowerCase())
  for (const bad of ['', 'zz', 'x\n', 'ß', '字', '👋', '1', 'Shift', 'Tab', '\n', '\t', '!'])
    assert.equal(letter(bad), null)
})
test('BOM, title trimming, case and roundtrip of the shipped packs', () => {
  for (const source of [standard, cold, orbit, shop]) {
    const parsed = parsePack(source)
    assert.deepEqual(parsePackFile('\uFEFF' + JSON.stringify(parsed)), parsed)
  }
  const pack = parsePack({
    ...standard,
    title: ' Ocean ',
    lines: standard.lines.map((t) => t.toUpperCase()),
  })
  assert.equal(pack.title, 'Ocean')
  assert.deepEqual(pack.lines, standard.lines)
  assert.deepEqual(rulesFor(undefined), defaults)
})
test('v1 rejects untrusted fields and unsupported values at both game entry points', () => {
  const badOptions = [
    { version: 0 },
    { lang: 'zh' },
    { id: '../../path' },
    { title: '<img src=x>' },
    { title: '   ' },
    { code: 'script' },
    { id: ' ' },
    { lines: [] },
    { lines: standard.lines.slice(0, 2) },
    { lines: Array(241).fill('a proper sentence') },
    { rules: null },
    { rules: { onError: 'constructor' } },
    { rules: { format: '__proto__' } },
    { rules: { url: 'remote' } },
    { rules: { maxErrors: 0 } },
    { rules: { maxErrors: 1.2 } },
    { rules: { maxErrors: '2' } },
    { rules: { maxErrors: 6 } },
    { rules: { format: 'attrition' }, lines: standard.lines.slice(0, 6) },
  ]
  for (const patch of badOptions) {
    const data = { ...standard, ...patch }
    assert.throws(() => parsePack(data))
    assert.throws(() => parsePackFile(JSON.stringify(data)))
  }
  for (const raw of [null, 42, 'hello', {}, [], { ...standard, lines: null }])
    assert.throws(() => parsePack(raw))
  assert.throws(() => parsePackFile(' '.repeat(maxPackBytes + 1)))
  assert.throws(() => parsePackFile('{'))
})
test('length, word, duplicate, language and whitespace rules', () => {
  for (const line of [
    standard.lines[1].toUpperCase(),
    'no',
    'two  white spaces',
    'no leading blank ',
    'a verylongwordwithseventeenletters',
    '这是一段不适合的文本',
    'hello my ship!',
    'a '.repeat(40) + 'b',
    'nonstopletters',
  ]) {
    assert.throws(() => parsePack({ ...standard, lines: [line, ...standard.lines] }))
  }
})
test('length bands are deterministic, increasing and without replacement', () => {
  for (let seed = 0; seed < 50; seed++) {
    const chosen = chooseLines(standard, 7, randomSource(seed))
    assert.deepEqual(chosen, chooseLines(standard, 7, randomSource(seed)))
    assert.equal(new Set(chosen).size, 7)
    assert.ok(chosen.every((v, i) => !i || v.length >= chosen[i - 1].length))
  }
})
test('every format terminates for all supported room sizes', () => {
  for (const format of Object.keys(formats) as Format[]) {
    for (let n = 2; n <= 8; n++) {
      const k = quota(format, n)
      assert.ok(k >= 1 && k < n)
      assert.equal(totalRounds(format, n), 1 + totalRounds(format, k))
    }
  }
  assert.equal(totalRounds('knockout', 8), 3)
  assert.equal(totalRounds('attrition', 8), 7)
  assert.equal(quota('knockout', 5), 3)
  assert.equal(quota('attrition', 5), 4)
})
test('the current word includes its terminating space until that space is accepted', () => {
  const text = 'keep watch now'
  assert.equal(correctedIndex('word', text, 4), 0)
  assert.equal(correctedIndex('word', text, 5), 5)
  assert.equal(correctedIndex('word', text, 7), 5)
  assert.equal(correctedIndex('line', text, 7), 0)
  assert.equal(correctedIndex('retry', text, 7), 7)
})
