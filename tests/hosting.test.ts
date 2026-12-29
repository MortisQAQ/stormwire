import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../src/cloud/worker.ts'
import { createRoomHub, maxClients, maxMessageBytes } from '../src/server/rooms.ts'
import type { ToClient } from '../src/core/protocol.ts'
import short from '../src/packs/zh-knocks.json'

const create = {
  t: 'create',
  name: 'Storm',
  fill: true,
  skill: 1,
  pack: {
    version: 1,
    id: 'weather',
    title: 'Weather',
    lang: 'en',
    lines: ['clouds over the bay', 'waves in the mist', 'a distant tower'],
  },
}
function setup() {
  let time = 0
  const hub = createRoomHub(() => time)
  function client() {
    const messages: ToClient[] = []
    const closed: number[] = []
    const peer = hub.connect({
      send: (json) => messages.push(JSON.parse(json)),
      close: (code) => closed.push(code),
    })
    return {
      ...peer,
      messages,
      closed,
      send: (data: unknown) => peer.message(JSON.stringify(data)),
      get code() {
        const msg = messages.find((m) => m.t === 'room')
        assert.ok(msg)
        return msg.lobby.code
      },
    }
  }
  return { hub, client, elapse: (ms: number) => (time += ms) }
}

test('only approved WebSocket upgrades reach the one shared room registry', async () => {
  let calls = 0
  const env = {
    ALLOWED_ORIGIN: 'https://example.org',
    ROOMS: {
      idFromName: (name: string) => name,
      get(id: unknown) {
        calls++
        assert.equal(id, 'stormwire-v1')
        return { fetch: async () => new Response('forwarded') }
      },
    },
  }
  const request = (path: string, headers: Record<string, string> = {}, method = 'GET') =>
    worker.fetch(new Request('https://server.example' + path, { headers, method }), env)
  const valid = { Upgrade: 'websocket', Origin: env.ALLOWED_ORIGIN }
  assert.equal(await (await request('/health')).text(), 'Stormwire OK')
  assert.equal((await request('/')).status, 404)
  assert.equal((await request('/wire', valid, 'POST')).status, 405)
  assert.equal((await request('/wire?room=ABCDE', valid)).status, 404)
  assert.equal((await request('/wire')).status, 426)
  assert.equal((await request('/wire', { Upgrade: 'websocket' })).status, 403)
  assert.equal((await request('/wire', { ...valid, Origin: 'https://other.example' })).status, 403)
  assert.equal(calls, 0)
  assert.equal(await (await request('/wire', valid)).text(), 'forwarded')
  assert.equal(calls, 1)
})

test('separate lobbies, departure and stale callbacks cannot leak game snapshots', () => {
  const { hub, client, elapse } = setup()
  const a = client(),
    b = client(),
    c = client()
  a.send(create)
  b.send(create)
  assert.notEqual(a.code, b.code)
  c.send({ t: 'join', name: 'Wave', code: a.code })
  c.send({ t: 'start' })
  assert.ok(!hub.playing)
  a.send({ t: 'start' })
  elapse(3100)
  hub.advance()
  assert.ok(hub.playing)
  assert.ok(c.messages.some((m) => m.t === 'game' && m.state.phase === 'live'))
  assert.equal(b.messages.length, 1)
  const code = a.code
  a.close()
  c.close()
  c.close()
  a.send(create)
  assert.equal(hub.size, 1)
  assert.ok(!hub.playing)
  const other = client()
  other.send({ t: 'join', name: 'Sun', code })
  assert.equal(other.messages.at(-1)?.t, 'error')
})

test('Chinese rooms require an IME-capable client and acknowledge each validated commit once', () => {
  const { hub, client, elapse } = setup()
  const a = client(),
    b = client()
  const request = { ...create, pack: short, protocol: 2, fill: false }
  a.send(request)
  assert.equal(a.messages.at(-1)?.t, 'error')
  a.send({ ...request, hanzi: true })
  const info = a.messages.at(-1)
  assert.ok(info?.t === 'room' && info.lobby.lang === 'zh')
  const join = { t: 'join', code: a.code, name: 'Wave', protocol: 2 }
  b.send(join)
  assert.equal(b.messages.at(-1)?.t, 'error')
  b.send({ ...join, hanzi: true })
  a.send({ t: 'start' })
  elapse(3100)
  hub.advance()
  const first = a.messages.at(-1)
  assert.ok(first?.t === 'game' && first.state.lang === 'zh')
  const line = first.state.text
  const send = (seq: number, key: string) => a.send({ t: 'type', round: 1, game: first.game, seq, key })
  for (const key of ['海'.repeat(33), 'abc', '。', '拼p音', ' ']) send(10, key)
  send(1, line.slice(0, 3))
  send(1, line.slice(3, 5))
  send(2, line.slice(3, 5) + '錯誤詞')
  hub.advance()
  const ack = a.messages.at(-1)
  assert.ok(ack?.t === 'game')
  assert.equal(ack.ack, 2)
  assert.equal(ack.state.racers[0].index, 5)
  assert.equal(ack.state.racers[0].misses, 1)
  assert.ok(ack.state.marks && Object.keys(ack.state.marks).length > 0)
  for (let i = 3; i < 6; i++) send(i, '海'.repeat(32))
  assert.deepEqual(a.closed, [4008])
  b.close()
  assert.equal(hub.size, 0)
})

test('idle seats expire, active matches survive a cleanup, and ended rooms are reclaimed', () => {
  const { hub, client, elapse } = setup()
  const a = client(),
    b = client(),
    c = client()
  a.send(create)
  b.send(create)
  elapse(30000)
  hub.sweep()
  assert.deepEqual(c.closed, [4001])
  elapse(569000)
  a.send({ t: 'start' })
  elapse(1500)
  hub.sweep()
  assert.deepEqual(b.closed, [4001])
  assert.equal(hub.size, 1)
  assert.ok(hub.playing)
  elapse(600000)
  hub.advance()
  assert.ok(!hub.playing)
  hub.sweep()
  assert.equal(hub.size, 1)
  elapse(600000)
  hub.sweep()
  assert.deepEqual(a.closed, [4001])
  assert.equal(hub.size, 0)
})

test('bounded messages, malformed data and connection capacity release their seats', () => {
  const { hub, client } = setup()
  const cases: [unknown, number][] = [
    [new ArrayBuffer(4), 4003],
    ['{', 4007],
    ['a'.repeat(maxMessageBytes + 1), 4009],
    ['电'.repeat(maxMessageBytes / 3 + 1), 4009],
  ]
  for (const [message, code] of cases) {
    const p = client()
    p.message(message)
    assert.deepEqual(p.closed, [code])
  }
  const a = client()
  a.send(create)
  a.message(' '.repeat(513))
  assert.deepEqual(a.closed, [4009])
  const b = client()
  for (let i = 0; i < 91; i++) b.send({ t: 'start' })
  assert.deepEqual(b.closed, [4008])
  assert.equal(hub.size, 0)
  const seats = Array.from({ length: maxClients }, client)
  assert.throws(client, /full/)
  for (const p of seats) p.close()
  assert.equal(hub.size, 0)
})
