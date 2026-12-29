import type { Pack } from './pack.ts'
import type { Language } from './language.ts'
import type { Difficulty, Entrant, Snapshot } from './match.ts'
import type { Rules } from './rules.ts'

export type Lobby = {
  lang: Language
  code: string
  host: string
  title: string
  rules: Rules
  fill: boolean
  skill: Difficulty
  pace?: number
  people: Entrant[]
  playing: boolean
}
export type ToClient =
  | { t: 'room'; self: string; lobby: Lobby }
  | { t: 'game'; game: number; state: Snapshot; ack: number }
  | { t: 'error'; message: string }
  | { t: 'home' }
export const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const basePort = 4317

export const protocol = 2
// English rooms remain interoperable with 0.4. Only clients that explicitly
// support whole-character input may create or join a Chinese room.
export type ConnectionRequest = { protocol?: number; hanzi?: true } & (
  | { t: 'create'; name: string; pack: Pack; fill: boolean; skill: Difficulty; pace?: number }
  | { t: 'join'; name: string; code: string }
)

export type InputMessage = { t: 'type'; game: number; round: number; seq: number; key: string }
export type ToServer = ConnectionRequest | InputMessage | { t: 'start' | 'leave' | 'return' }
