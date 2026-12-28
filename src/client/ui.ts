import type { Difficulty } from '../core/match.ts'
import type { ConnectionRequest } from '../core/protocol.ts'
import type { Settings } from './library.ts'

export const dialogs = {
  pause: ['比赛暂停', 'pause'],
  leave: ['离开比赛？', 'out'],
  settings: ['电台设置', 'gear'],
  skill: ['选择电脑难度', 'level'],
  help: ['玩法说明', 'help'],
  packs: ['题库工坊', 'folder'],
  editor: ['新建英文题库', 'book'],
  remove: ['移除本地题库', 'trash'],
  friends: ['好友房间', 'group'],
  invite: ['邀请好友', 'copy'],
} as const
export type Panel = keyof typeof dialogs
export type UserAction =
  Panel | 'solo' | 'again' | 'exit' | 'close' | 'sound' | 'fullscreen' | 'start' | 'return' | 'watch'
export type Actions = {
  go: (action: UserAction) => void
  notice: (message: string) => void
  apply: (patch: Partial<Settings>) => void
  skill: (d: Difficulty) => void
  select: (id: string) => void
  install: (content: string) => void
  remove: (id: string) => void
  connect: (request: ConnectionRequest) => void
}

export function two(n: number) {
  return String(Math.floor(Math.max(0, n))).padStart(2, '0')
}
export function asClock(ms: number) {
  const seconds = Math.ceil(Math.max(0, ms) / 1000)
  return two(seconds / 60) + ':' + two(seconds % 60)
}
export const invitedCode = () => location.hash.match(/^#room=([A-Z0-9]{5})$/i)?.[1]?.toUpperCase() || ''
export const inviteUrl = (code: string) => location.origin + location.pathname + '#room=' + code
