/** Exercise the released server with eight independent WebSocket clients.
 * Defaults to loopback. Set both test URLs explicitly to check a deployed server.
 */
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { WebSocket } from 'ws'
import { hostGame } from './host.mjs'

const pack = JSON.parse(await readFile('examples/cold-front.json', 'utf8'))
const wire = process.env.STORMWIRE_TEST_WIRE
const site = process.env.STORMWIRE_TEST_URL
if (wire) {
  assert.ok(site, 'Remote checks need STORMWIRE_TEST_URL as the browser origin')
  assert.match(wire, /^wss?:\/\/[^/]+\/wire$/)
}
const host = wire
  ? { url: new URL('/', wire.replace(/^ws/, 'http')).href, close: async () => {} }
  : await hostGame()
const sockets = []

async function station() {
  const ws = new WebSocket(wire || host.url.replace('http:', 'ws:') + 'wire', {
    origin: new URL(wire ? site : host.url).origin,
    handshakeTimeout: 15000,
  })
  sockets.push(ws)
  let game,
    room,
    error,
    seq = 0
  ws.on('message', (data) => {
    const message = JSON.parse(data.toString())
    if (message.t === 'game') game = message
    if (message.t === 'room') {
      room = message
      if (!room.lobby.playing) {
        game = undefined
        seq = 0
      }
    }
    if (message.t === 'error') error = message.message
  })
  await once(ws, 'open')
  const send = (data) => ws.send(JSON.stringify(data))
  return {
    send,
    get room() {
      return room?.lobby
    },
    get id() {
      return room?.self
    },
    get state() {
      return game?.state
    },
    get error() {
      return error
    },
    get ack() {
      return game?.ack
    },
    get game() {
      return game?.game
    },
    key: (key) => send({ t: 'type', game: game.game, round: game.state.round, seq: ++seq, key }),
  }
}
async function longRoom() {
  const passage = JSON.parse(await readFile('examples/riptide.json', 'utf8'))
  const peers = await Promise.all(Array.from({ length: 8 }, () => station()))
  const [captain, second] = peers
  captain.send({
    t: 'create',
    name: 'Lead',
    fill: false,
    skill: 3,
    pace: 112,
    protocol: 2,
    pack: passage,
  })
  await until(() => captain.room, 'long room')
  const code = captain.room.code
  second.send({ t: 'join', name: 'OldRelease', code })
  await until(() => second.error, 'older client gets an update notice')
  assert.match(second.error, /刷新/)
  for (let i = 1; i < peers.length; i++) {
    peers[i].send({ t: 'join', name: 'Boat' + i, protocol: 2, code })
    await until(() => peers[i].room, 'versioned peer')
  }
  await until(() => peers.every((p) => p.room?.people.length === 8), 'long roster')
  captain.send({ t: 'start' })
  await until(() => peers.every((p) => p.state?.phase === 'live'), 'continuous course begins')
  assert.ok(peers.every((p) => p.room.pace === 112))
  const { text, gates, start } = captain.state
  assert.deepEqual(text, passage.lines[0])
  assert.equal(gates.length, 4)
  for (let i = 1; i < 8; i++) for (const c of text.slice(0, 10 - i)) peers[i].key(c)
  await until(() => peers.slice(1).every((p, i) => p.ack === 9 - i), 'initial inputs')
  let sent = 0
  for (let stage = 0; stage < 4; stage++) {
    for (const key of text.slice(sent, gates[stage])) {
      captain.key(key)
      sent++
      if (sent % 10 === 0) await new Promise((resolve) => setTimeout(resolve, 400))
    }
    const active = [6, 4, 2, 1][stage]
    await until(
      () => peers.every((p) => p.state.racers.filter((r) => r.status !== 'out').length === active),
      'cut ' + stage,
    )
    assert.ok(
      peers.every(
        (p) => p.state.start === start && p.state.text === text && p.state.racers[0].index === sent,
      ),
    )
    if (stage === 0) {
      second.send({ t: 'type', game: captain.game, seq: 10, round: 1, key: text[9] })
      await until(() => second.ack === 10, 'late input for previous sector')
      assert.equal(second.state.racers[1].index, 10)
    }
  }
  for (const p of peers) {
    assert.equal(p.state.phase, 'over')
    assert.equal(p.state.winner, captain.id)
    assert.deepEqual(
      p.state.racers.map((r) => r.place),
      [1, 2, 3, 4, 5, 6, 7, 8],
    )
    assert.equal(p.state.racers[7].cut.gap, 2)
    assert.equal(p.state.racers[1].cut.gap, text.length - 10)
  }
  console.log('Eight clients agreed on four live cuts, retained leads, delayed input and final margins.')
}
async function until(check, message) {
  const end = performance.now() + 15000
  while (!check()) {
    if (performance.now() > end) throw Error('Timeout: ' + message)
    await new Promise((resolve) => setTimeout(resolve, 24))
  }
}

try {
  const health = await fetch(host.url + 'health', { signal: AbortSignal.timeout(15000) })
  assert.equal(await health.text(), 'Stormwire OK')
  const people = []
  const first = await station()
  first.send({ t: 'create', name: 'North', skill: 1, fill: false, pack: { ...pack, untrusted: true } })
  await until(() => first.error, 'reject invalid pack')
  assert.equal(first.room, undefined)
  first.send({ t: 'create', name: 'North', skill: 1, fill: false, pack })
  await until(() => first.room, 'create')
  people.push(first)
  for (let i = 1; i <= 7; i++) {
    const next = await station()
    next.send({ t: 'join', name: 'Seat' + (i + 1), code: first.room.code })
    await until(() => next.room, 'join')
    people.push(next)
  }
  await until(() => people.every((p) => p.room.people.length === 8), 'all members see roster')
  const extra = await station()
  extra.send({ t: 'join', name: 'Ninth', code: first.room.code })
  await until(() => extra.error, 'full lobby rejection')
  assert.equal(extra.room, undefined)
  first.send({ t: 'start' })
  await until(() => people.every((p) => p.state?.phase === 'live'), 'first round')
  const text = first.state.text
  assert.ok(people.every((p) => p.state.text === text))
  assert.equal(first.state.cutoff, 7)
  assert.equal(first.state.rounds, 7)
  assert.equal(first.state.rules.maxErrors, 4)
  assert.equal(first.state.rules.onError, 'line')
  // Eliminate one seat by the agreed custom penalty. All eight views must
  // agree even though only one player entered anything.
  const last = people.at(-1)
  for (const c of text.slice(0, 3)) last.key(c)
  last.key(text[3] === 'z' ? 'x' : 'z')
  await until(() => last.ack === 4, 'rewind acknowledgement')
  assert.equal(last.state.racers[7].index, 0)
  for (let i = 0; i < 3; i++) last.key(text[0] === 'z' ? 'x' : 'z')
  await until(() => people.every((p) => p.state.phase === 'break'), 'first cut')
  assert.ok(people.every((p) => p.state.racers[7].place === 8))
  assert.ok(people.every((p) => p.state.racers[7].loss === 'errors'))
  await until(() => people.every((p) => p.state.round === 2 && p.state.phase === 'live'), 'second round')
  const second = first.state
  assert.equal(second.order.length, 7)
  assert.equal(second.cutoff, 6)
  first.send({ t: 'type', game: first.game - 1, round: 2, seq: 90, key: second.text[0] })
  first.key(second.text[0])
  await until(() => first.ack === 1, 'discard stale game then accept current input')
  assert.equal(first.state.racers[0].index, 1)
  for (let i = 1; i <= 6; i++) people[i].send({ t: 'leave' })
  await until(
    () => first.state.phase === 'over' && last.state.phase === 'over',
    'two remaining peers agree on host win',
  )
  assert.equal(first.state.winner, first.id)
  assert.equal(last.state.winner, first.id)
  first.send({ t: 'return' })
  await until(() => !first.room.playing && !last.room.playing, 'return to lobby')
  assert.equal(first.room.people.length, 2)
  first.send({ t: 'start' })
  await until(() => first.state?.phase === 'ready' && last.state?.phase === 'ready', 'rematch')
  assert.equal(first.game, 2)
  assert.equal(first.state.rounds, 1)
  assert.equal(first.ack, 0)
  console.log(
    'Eight peers agreed on a custom pack, rewind, first cut, leaves, rematch and sequence reset.',
  )
  for (const ws of sockets) ws.close()
  await longRoom()
} finally {
  for (const ws of sockets) ws.terminate()
  await host.close()
}
