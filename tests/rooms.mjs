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
} finally {
  for (const ws of sockets) ws.terminate()
  await host.close()
}
