import type { GameEvent } from '../mods/api.ts'
import { Match, makeRoster, type Difficulty, type Player, type Snapshot } from '../core/match.ts'
import { ChaseDeck, type Pack } from '../core/pack.ts'
import { attempt, committed } from '../core/language.ts'
import { applyChaseKey } from '../core/chase.ts'
import { RaceSignals } from './signals.ts'
import { correctedIndex } from '../core/rules.ts'
import { protocol } from '../core/protocol.ts'
import type { ConnectionRequest, InputMessage, Lobby, ToClient, ToServer } from '../core/protocol.ts'

export interface ClientState {
  /** Local-only ink. Never put a mistyped character at a rewound cursor. */
  misprint?: { index: number; key: string }
  self: string
  connecting: boolean
  room?: Lobby
  match?: Snapshot
  watching: boolean
}
export const initialState = (): ClientState => ({ self: 'local', connecting: false, watching: false })

export function screenFor(s: Snapshot, p: Player, watching: boolean) {
  if (s.phase === 'over' || (p.status === 'out' && !watching)) return 'result'
  if (p.status === 'out') return 'watch'
  if (s.phase === 'break' || p.status === 'safe') return 'pass'
  return 'live'
}

export type PresentationEvent = GameEvent
export type SessionHooks = {
  update: (value: ClientState) => void
  effect: (event: PresentationEvent) => void
  notice: (message: string) => void
}

// Predict only the local cursor and counters. The host owns places and transitions.
export function echo(s: Snapshot, p: Player, key: string) {
  if (!canType(s, p)) return
  const input = committed(key, s.lang)
  if (!input) return
  for (const c of attempt(s.text, p.index, input).keys) {
    if (s.gates) applyChaseKey(p, s.text, s.rules, c !== s.text[p.index], s.lang)
    else if (c === s.text[p.index]) {
      p.index++
      p.total++
    } else {
      p.errors++
      p.misses++
      p.index = correctedIndex(s.rules.onError, s.text, p.index, s.lang)
    }
  }
}
function canType(s: Snapshot, p: Player) {
  return (
    p.status === 'typing' &&
    s.phase === 'live' &&
    p.index < s.text.length &&
    p.errors < s.rules.maxErrors
  )
}

export class PlaySession {
  private deck = new ChaseDeck()
  private state = initialState()
  private solo?: Match
  private socket?: WebSocket
  private game = 0
  private seq = 0
  private pending: InputMessage[] = []
  private anchor = 0
  private pausedAt: number | null = null
  private lastCue = ''
  private inDanger = false
  private signals = new RaceSignals()
  private hooks: SessionHooks
  constructor(hooks: SessionHooks) {
    this.hooks = hooks
  }
  private player(s: Snapshot) {
    return s.racers.find((p) => p.id === this.state.self)!
  }

  private publish() {
    const { match: s, self, watching } = this.state
    if (!s) {
      this.hooks.update({ ...this.state })
      return
    }
    const me = this.player(s)
    const screen = screenFor(s, me, watching)
    if (
      this.state.misprint &&
      (s.phase !== 'live' || screen !== 'live' || this.state.misprint.index !== me.index)
    )
      delete this.state.misprint
    const countdown = s.phase === 'ready' ? Math.max(1, Math.ceil((s.until - s.now) / 1000)) : 0
    this.signals.update(s, me, this.hooks.effect, screen)
    const cue = screen === 'result' ? 'result' : screen + '-' + (s.gates ? 1 : s.round) + '-' + countdown
    if (cue !== this.lastCue) {
      if (screen === 'live') this.hooks.effect({ type: 'count', remaining: countdown })
      if (screen === 'pass') this.hooks.effect({ type: 'pass' })
      if (screen === 'result') this.hooks.effect({ type: s.winner === self ? 'win' : 'lose' })
      this.lastCue = cue
    }
    const danger =
      screen === 'live' &&
      s.phase === 'live' &&
      (s.until - s.now <= 5000 || me.errors === s.rules.maxErrors - 1)
    if (danger && !this.inDanger) this.hooks.effect({ type: 'danger' })
    this.inDanger = danger
    // Svelte consumes immutable snapshots and never mutates the simulation.
    this.hooks.update({ ...this.state, match: { ...s, racers: s.racers.map((p) => ({ ...p })) } })
  }
  private resetRound() {
    delete this.state.misprint
    this.seq = 0
    this.pending = []
    this.pausedAt = null
    this.state.watching = false
    this.lastCue = ''
    this.inDanger = false
    this.signals = new RaceSignals()
  }
  startSolo(pack: Pack, skill: Difficulty, seed: number, at: number, pace?: number) {
    if (this.socket) return
    this.state = initialState()
    this.resetRound()
    const players = makeRoster([{ id: this.state.self, name: 'You', bot: false }], true, seed)
    this.solo = new Match(players, pack, skill, seed, 0, pace, this.deck)
    this.state.match = this.solo.s
    this.anchor = at
    this.hooks.effect({ type: 'start' })
    this.publish()
  }
  pause(at: number) {
    if (this.solo && this.pausedAt === null) this.pausedAt = at
  }
  resume(at: number) {
    if (this.pausedAt !== null) {
      this.anchor += at - this.pausedAt
      this.pausedAt = null
    }
  }
  private advance(now: number) {
    if (!this.solo || this.pausedAt !== null) return
    const s = this.solo.s
    this.solo.advance(now - this.anchor)
    if (this.player(s).status === 'safe' && s.phase === 'live') {
      this.solo.skipAI()
      this.anchor = now - s.now
    }
  }
  tick(now: number) {
    if (
      !this.solo ||
      this.pausedAt !== null ||
      this.solo.s.phase === 'over' ||
      this.player(this.solo.s).status === 'out'
    )
      return
    this.advance(now)
    this.publish()
  }
  strike(input: string, now: number) {
    const s = this.state.match
    const value = committed(input, s?.lang)
    if (!value || !s || this.pausedAt !== null) return
    const round = s.round
    this.advance(now)
    const p = this.player(s)
    if (!canType(s, p) || (!s.gates && s.round !== round)) {
      if (this.solo) this.publish()
      return
    }
    const { keys: key, wrong } = attempt(s.text, p.index, value)
    const lastIndex = p.index + key.length - 1
    if (this.solo) {
      const result = this.solo.key(p.id, key, now - this.anchor, round)
      if (result === 'ignored') return
      this.advance(now)
    } else if (this.state.room) {
      const event: InputMessage = { t: 'type', game: this.game, seq: ++this.seq, round, key }
      if (!this.send(event)) return
      this.pending.push(event)
      echo(s, p, key)
    }
    this.state.misprint =
      wrong && p.index === lastIndex ? { index: lastIndex, key: key.slice(-1) } : undefined
    // One cue per IME confirmation. The submitted prefix is the only text
    // sent to the host. Pre-edit strings and unused suffixes stay local.
    this.hooks.effect({ type: 'key', key, wrong })
    this.publish()
  }
  watch() {
    this.state.watching = true
    this.publish()
  }
  private send(message: ToServer) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false
    this.socket.send(JSON.stringify(message))
    return true
  }
  roomAction(t: 'start' | 'return') {
    this.send({ t })
  }

  connect(url: string, request: ConnectionRequest) {
    if (this.socket || this.solo) return
    const ws = (this.socket = new WebSocket(url))
    this.state.connecting = true
    this.publish()
    const timeout = setTimeout(() => {
      if (this.socket === ws && !this.state.room) {
        this.exit(false)
        this.hooks.notice('房间服务器未响应，请检查连接')
      }
    }, 8000)
    ws.onopen = () => {
      if (this.socket === ws) this.send({ ...request, protocol, hanzi: true })
    }
    ws.onmessage = (ev) => {
      if (this.socket !== ws) return
      try {
        this.receive(JSON.parse(ev.data))
      } catch {
        ws.close(4000, 'Unexpected room data')
      }
    }
    ws.onclose = (ev) => {
      clearTimeout(timeout)
      if (this.socket !== ws) return
      this.exit(!!this.state.room)
      if (ev.code === 4008 || ev.code === 1008) this.hooks.notice('发送频率过高，请重新加入')
      else if (ev.code === 4001) this.hooks.notice('房间长时间没有活动，请重新加入')
      else
        this.hooks.notice(
          ev.code === 1006 ? '无法连接好友房，请检查网络后重试' : '房间连接已断开，请重新加入',
        )
    }
    ws.onerror = () => ws.close()
  }
  private receive(message: ToClient) {
    switch (message.t) {
      case 'room': {
        const joined = !this.state.room || (!!this.state.match && !message.lobby.playing)
        this.state.connecting = false
        this.state.room = message.lobby
        this.state.self = message.self
        if (!message.lobby.playing) {
          this.state.match = undefined
          this.resetRound()
          if (joined) this.hooks.effect({ type: 'joined' })
        }
        this.publish()
        break
      }
      case 'game': {
        if (!this.state.match || this.game !== message.game) {
          this.game = message.game
          this.resetRound()
          this.hooks.effect({ type: 'start' })
        }
        const s = (this.state.match = message.state)
        this.pending = this.pending.filter(
          (e) => e.seq > message.ack && (s.gates || e.round === s.round),
        )
        for (const k of this.pending) echo(s, this.player(s), k.key)
        this.publish()
        break
      }
      case 'error':
        if (!this.state.room) this.exit(false)
        this.hooks.notice(message.message)
        break
      case 'home':
        this.exit()
    }
  }
  exit(notify = true) {
    if (this.socket) {
      this.send({ t: 'leave' })
      this.socket.close()
      this.socket = undefined
    }
    this.solo = undefined
    this.state = initialState()
    this.resetRound()
    if (notify) this.hooks.effect({ type: 'reset' })
    this.publish()
  }
}
