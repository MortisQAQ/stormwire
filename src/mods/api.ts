/** Public API for reviewed, build-time extensions. This code executes in the
 * page with the same privileges as the client. Never load executable code from
 * a workshop file. Downloadable content uses src/core/pack.ts instead.
 */
export type GameEvent =
  | { type: 'key'; key: string; wrong: boolean }
  | { type: 'count'; remaining: number }
  | { type: 'pass' | 'win' | 'lose' | 'danger' }
  | { type: 'eliminated'; name: string; id: string; pan: number; delay: number; self: boolean }
  | { type: 'checkpoint'; stage: number; left: number }
  | { type: 'rival'; pan: number; distance: number }
  | { type: 'lead'; ahead: boolean }
  | { type: 'overload'; rewind: number }
  | { type: 'reset' | 'joined' | 'start' }
export interface ModContext {
  /** The display surface. Add a scoped class, never replace its Svelte children. */
  screen: HTMLElement
  /** A short plain-text status. Built-in controls and warnings take priority. */
  hint: (message: string) => void
}
export interface ModInstance {
  onEvent?: (event: Readonly<GameEvent>) => void
  dispose?: () => void
}
export interface ClientMod {
  id: string
  name: string
  enabledByDefault: boolean
  activate: (context: ModContext) => ModInstance
}
