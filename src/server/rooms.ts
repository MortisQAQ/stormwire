import { protocol } from '../core/protocol.ts'
import { isDifficulty, isPace } from '../core/bots.ts'
import { Match, makeRoster, type Difficulty } from '../core/match.ts'
import { ChaseDeck, parsePack, type Pack } from '../core/pack.ts'
import { committed } from '../core/language.ts'
import { rulesFor } from '../core/rules.ts'
import { alphabet, type Lobby, type ToClient } from '../core/protocol.ts'

/** Small transport boundary shared by the Node and Workers adapters. */
export interface Channel {
  send: (json: string) => void
  close: (code: number, reason: string) => void
}
export const maxMessageBytes = 48 * 1024
export const maxClients = 96
const handshakeMs = 30_000
const lobbyMs = 10 * 60_000
const encoder = new TextEncoder()
const random32 = () => crypto.getRandomValues(new Uint32Array(1))[0]

interface Peer {
  channel: Channel
  id: string
  name: string
  room?: Room
  ack: number
  tokens: number
  last: number
  connected: number
}
interface Room {
  deck: ChaseDeck
  code: string
  game: number
  pack: Pack
  peers: Peer[]
  fill: boolean
  skill: Difficulty
  pace?: number
  match?: Match
  touched: number
  ended?: number
}

export function createRoomHub(clock: () => number) {
  const clients = new Set<Peer>(),
    rooms = new Map<string, Room>()

  function send(p: Peer, message: ToClient) {
    p.channel.send(JSON.stringify(message))
  }

  function disconnect(p: Peer, code?: number, reason = '') {
    if (!clients.delete(p)) return
    leave(p)
    if (code) p.channel.close(code, reason)
  }

  function warn(p: Peer, message: string) {
    send(p, { t: 'error', message })
  }
  function lobby(r: Room) {
    if (!r.peers.length) return
    const data: Lobby = {
      lang: r.pack.lang,
      code: r.code,
      host: r.peers[0].id,
      title: r.pack.title,
      rules: rulesFor(r.pack.rules),
      fill: r.fill,
      skill: r.skill,
      pace: r.pace,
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
    p.connected = clock()
    room.peers = room.peers.filter((x) => x !== p)
    if (!room.peers.length) {
      rooms.delete(room.code)
      return
    }
    if (room.match) {
      room.match.drop(p.id, clock())
      broadcast(room)
    }
    room.touched = clock()
    lobby(room)
  }
  function newCode() {
    let code = ''
    do {
      code = Array.from({ length: 5 }, () => alphabet[random32() % alphabet.length]).join('')
    } while (rooms.has(code))
    return code
  }
  function receive(p: Peer, raw: unknown) {
    const now = clock()
    p.tokens = Math.min(90, p.tokens + (now - p.last) * 0.028)
    p.last = now
    if (--p.tokens < 0) {
      disconnect(p, 4008, 'Too many messages')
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
        if (pack.lang === 'zh' && (data.protocol !== protocol || data.hanzi !== true))
          return warn(p, '创建中文房间前请刷新游戏')
        room = {
          deck: new ChaseDeck(),
          code: newCode(),
          touched: now,
          game: 0,
          peers: [],
          pack,
          fill: data.fill === true,
          skill: isDifficulty(data.skill) ? data.skill : 1,
          pace: pack.rules?.format === 'chase' && isPace(data.pace) ? data.pace : undefined,
        }
        rooms.set(room.code, room)
      } else {
        if (typeof data.code !== 'string') return warn(p, '请输入 5 位房间码')
        const target = rooms.get(data.code)
        if (!target) return warn(p, '找不到该房间，请检查房间码')
        if (target.pack.lang === 'zh' && (data.protocol !== protocol || data.hanzi !== true))
          return warn(p, '这是中文房间，请刷新游戏后重新加入')
        if ((target.pack.rules?.format === 'chase' || target.skill > 2) && data.protocol !== protocol)
          return warn(p, '这个房间使用新版赛制，请刷新游戏后重新加入')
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
      room.touched = now
      lobby(room)
      return
    }
    if (!r) return
    if (data.t === 'start' && p === r.peers[0] && !r.match) {
      if (r.peers.length < 2 && !r.fill) return warn(p, '请等待第二位玩家加入')
      const seed = random32()
      const list = makeRoster(
        r.peers.map((q) => ({ id: q.id, name: q.name, bot: false })),
        r.fill,
        seed,
      )
      for (const q of r.peers) q.ack = 0
      r.ended = undefined
      r.game++
      r.match = new Match(list, r.pack, r.skill, seed, now, r.pace, r.deck)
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
      const keys = committed(data.key, r.pack.lang)
      if (!keys || !Number.isInteger(data.round)) return
      // A phrase is one sequence number but spends the same input budget
      // as its individual letters. One token has already been charged.
      p.tokens -= keys.length - 1
      if (p.tokens < 0) return disconnect(p, 4008, 'Too many characters')
      p.ack = data.seq
      r.match.key(p.id, keys, now, data.round)
    }
    if (data.t === 'return' && r.ended !== undefined && p === r.peers[0]) {
      r.touched = now
      r.match = undefined
      r.ended = undefined
      lobby(r)
    }
  }

  function connect(channel: Channel) {
    if (clients.size >= maxClients) throw Error('Room server full')
    const now = clock()
    const p: Peer = {
      id: crypto.randomUUID(),
      name: '',
      channel,
      ack: 0,
      tokens: 90,
      last: now,
      connected: now,
    }
    clients.add(p)
    return {
      message(data: unknown) {
        if (!clients.has(p)) return
        if (typeof data !== 'string') return disconnect(p, 4003, 'Text only')
        const limit = p.room ? 512 : maxMessageBytes
        if (data.length > limit || (data.length > limit / 3 && encoder.encode(data).length > limit))
          return disconnect(p, 4009, 'Message too large')
        let raw: unknown
        try {
          raw = JSON.parse(data)
        } catch {
          return disconnect(p, 4007, 'Invalid JSON')
        }
        receive(p, raw)
      },
      close() {
        disconnect(p)
      },
    }
  }

  function advance() {
    const now = clock()
    for (const r of rooms.values()) {
      if (!r.match || r.ended !== undefined) continue
      r.match.advance(now)
      broadcast(r)
    }
  }

  function sweep() {
    const now = clock()
    for (const p of clients) {
      if (!p.room && now - p.connected >= handshakeMs) disconnect(p, 4001, 'Join timeout')
    }
    for (const r of rooms.values()) {
      // Never evict a spectator or a slow typist during a running match.
      if (r.match && r.ended === undefined) continue
      if (now - (r.ended ?? r.touched) >= lobbyMs)
        for (const p of [...r.peers]) disconnect(p, 4001, 'Idle room')
    }
  }

  return {
    connect,
    advance,
    sweep,
    get size() {
      return clients.size
    },
    get playing() {
      for (const r of rooms.values()) if (r.match && r.ended === undefined) return true
      return false
    },
  }
}
