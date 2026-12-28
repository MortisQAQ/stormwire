import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { randomInt, randomUUID } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { WebSocketServer, WebSocket } from 'ws'
import { Match, makeRoster, type Difficulty } from '../core/match.ts'
import { parsePack, letter, type Pack } from '../core/pack.ts'
import { rulesFor } from '../core/rules.ts'
import { alphabet, basePort, type Lobby, type ToClient } from '../core/protocol.ts'

const html = readFileSync(join(__dirname, 'index.html'))
const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || basePort)
const server = createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Referrer-Policy', 'no-referrer')
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
  if (req.url === '/health')
    return res.writeHead(200, { 'Content-Type': 'text/plain' }).end('Stormwire OK')
  if (req.url?.split('?')[0] !== '/' && req.url?.split('?')[0] !== '/index.html')
    return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': html.byteLength })
  res.end(req.method === 'HEAD' ? undefined : html)
})
interface Peer {
  ws: WebSocket
  id: string
  name: string
  room?: Room
  ack: number
  tokens: number
  last: number
  active: boolean
}
interface Room {
  code: string
  game: number
  pack: Pack
  peers: Peer[]
  fill: boolean
  skill: Difficulty
  match?: Match
  ended?: number
}
const clients = new Set<Peer>(),
  rooms = new Map<string, Room>()
const wss = new WebSocketServer({ noServer: true, maxPayload: 49152, perMessageDeflate: false })
server.on('upgrade', (req, socket, head) => {
  let same = false
  try {
    same = new URL(req.headers.origin || '').host === req.headers.host
  } catch {}
  if (!same || req.url !== '/wire' || clients.size >= 96) {
    socket.destroy()
    return
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req))
})

function send(p: Peer, msg: ToClient) {
  if (p.ws.readyState === WebSocket.OPEN && p.ws.bufferedAmount < 512000) p.ws.send(JSON.stringify(msg))
}
function warn(p: Peer, message: string) {
  send(p, { t: 'error', message })
}
function lobby(r: Room) {
  if (!r.peers.length) return
  const data: Lobby = {
    code: r.code,
    host: r.peers[0].id,
    title: r.pack.title,
    rules: rulesFor(r.pack.rules),
    fill: r.fill,
    skill: r.skill,
    playing: !!r.match,
    people: r.peers.map((p) => ({ id: p.id, name: p.name, bot: false })),
  }
  for (const p of r.peers) send(p, { t: 'room', self: p.id, lobby: data })
}
function broadcast(r: Room) {
  if (!r.match) return
  const state = r.match.s
  if (state.phase === 'over' && r.ended === undefined) r.ended = state.now
  for (const p of r.peers) send(p, { t: 'game', game: r.game, state, ack: p.ack })
}

function leave(p: Peer) {
  const room = p.room
  if (!room) return
  p.room = undefined
  room.peers = room.peers.filter((x) => x !== p)
  if (!room.peers.length) {
    rooms.delete(room.code)
    return
  }
  if (room.match) {
    room.match.drop(p.id, performance.now())
    broadcast(room)
  }
  lobby(room)
}
function newCode() {
  let code = ''
  do {
    code = Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join('')
  } while (rooms.has(code))
  return code
}
function receive(p: Peer, raw: unknown) {
  const now = performance.now()
  p.tokens = Math.min(90, p.tokens + (now - p.last) * 0.028)
  p.last = now
  if (--p.tokens < 0) {
    p.ws.close(1008, 'Too many messages')
    return
  }
  if (!raw || Array.isArray(raw) || typeof raw !== 'object') return
  const data = raw as Record<string, unknown>
  const r = p.room
  if (data.t === 'leave') {
    leave(p)
    send(p, { t: 'home' })
    return
  }
  if (data.t === 'create' || data.t === 'join') {
    if (r) return warn(p, '已在一个房间中')
    if (typeof data.name !== 'string' || !/^[a-z0-9_-]{1,12}$/i.test(data.name))
      return warn(p, '呼号用 1–12 个英文字母、数字、短横线或下划线')
    let room: Room
    if (data.t === 'create') {
      let pack: Pack
      try {
        pack = parsePack(data.pack)
      } catch {
        return warn(p, '题库格式不正确')
      }
      room = {
        code: newCode(),
        game: 0,
        peers: [],
        pack,
        fill: data.fill === true,
        skill: data.skill === 0 || data.skill === 2 ? data.skill : 1,
      }
      rooms.set(room.code, room)
    } else {
      if (typeof data.code !== 'string') return warn(p, '请输入 5 位房间码')
      const target = rooms.get(data.code)
      if (!target) return warn(p, '找不到该房间，请检查房间码')
      if (target.match) return warn(p, '该房间的比赛还没有结束')
      if (target.peers.length >= 8) return warn(p, '这间电台已满')
      const name = data.name.toLowerCase()
      if (target.peers.some((q) => q.name.toLowerCase() === name))
        return warn(p, '房间中已有同名呼号，请换一个')
      room = target
    }
    p.name = data.name
    room.peers.push(p)
    p.room = room
    lobby(room)
    return
  }
  if (!r) return
  if (data.t === 'start' && p === r.peers[0] && !r.match) {
    if (r.peers.length < 2 && !r.fill) return warn(p, '请等待第二位玩家加入')
    const seed = randomInt(0x100000000)
    const list = makeRoster(
      r.peers.map((q) => ({ id: q.id, name: q.name, bot: false })),
      r.fill,
      seed,
    )
    for (const q of r.peers) q.ack = 0
    r.ended = undefined
    r.game++
    r.match = new Match(list, r.pack, r.skill, seed, now)
    lobby(r)
    broadcast(r)
    return
  }
  if (
    data.t === 'type' &&
    data.game === r.game &&
    r.match &&
    r.ended === undefined &&
    typeof data.seq === 'number' &&
    Number.isSafeInteger(data.seq) &&
    data.seq > p.ack &&
    typeof data.round === 'number'
  ) {
    if (typeof data.key !== 'string' || !letter(data.key)) return
    p.ack = data.seq
    r.match.key(p.id, data.key, now, data.round)
  }
  if (data.t === 'return' && r.ended !== undefined && p === r.peers[0]) {
    r.match = undefined
    r.ended = undefined
    lobby(r)
  }
}
wss.on('connection', (ws) => {
  const p: Peer = {
    id: randomUUID().slice(0, 8),
    name: '',
    ws,
    ack: 0,
    tokens: 90,
    last: performance.now(),
    active: true,
  }
  clients.add(p)
  ws.on('message', (data, isBinary) => {
    if (isBinary) return ws.close(1003)
    try {
      receive(p, JSON.parse(data.toString()))
    } catch {
      ws.close(1007)
    }
  })
  ws.on('pong', () => {
    p.active = true
  })
  ws.on('error', () => ws.terminate())
  ws.on('close', () => {
    leave(p)
    clients.delete(p)
  })
})
setInterval(() => {
  const now = performance.now()
  for (const r of rooms.values()) {
    if (!r.match || r.ended !== undefined) continue
    r.match.advance(now)
    broadcast(r)
  }
}, 60).unref()
setInterval(() => {
  for (const p of clients) {
    if (!p.active || (!p.room && performance.now() - p.last > 120000)) {
      p.ws.terminate()
      continue
    }
    p.active = false
    p.ws.ping()
  }
}, 25000).unref()
server.listen(port, host, () => {
  const address = server.address()
  const bound = typeof address === 'object' && address ? address.port : port
  if (host !== '0.0.0.0') {
    console.log('Stormwire • http://' + host + ':' + bound + '/')
    return
  }
  console.log('Stormwire - host and guests should use the same LAN address.')
  console.log('Local only: http://127.0.0.1:' + bound + '/')
  for (const addresses of Object.values(networkInterfaces())) {
    for (const a of addresses ?? []) {
      if (
        a.family !== 'IPv4' ||
        a.internal ||
        !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)
      )
        continue
      console.log('LAN: http://' + a.address + ':' + bound + '/')
    }
  }
})
