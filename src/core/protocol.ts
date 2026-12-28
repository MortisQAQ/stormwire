import type { Pack } from './pack.ts'
import type { Difficulty, Entrant, Snapshot } from './match.ts'
import type { Rules } from './rules.ts'

export type Lobby = {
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
export type ConnectionRequest = { protocol?: number } & (
  | { t: 'create'; name: string; pack: Pack; fill: boolean; skill: Difficulty; pace?: number }
  | { t: 'join'; name: string; code: string }
)

export type InputMessage = { t: 'type'; game: number; round: number; seq: number; key: string }
export type ToServer = ConnectionRequest | InputMessage | { t: 'start' | 'leave' | 'return' }
