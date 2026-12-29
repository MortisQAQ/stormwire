import type { Player } from '../core/match.ts'

// Fixed moorings. Keep the index when someone drops, even in a two-person lobby.
const moorings = [
  [0.174, 0.582, 1],
  [0.291, 0.414, 0.73],
  [0.398, 0.52, 0.58],
  [0.503, 0.376, 0.526],
  [0.613, 0.526, 0.62],
  [0.714, 0.44, 0.76],
  [0.826, 0.588, 1.04],
] as const
const order = [0, 6, 2, 4, 1, 5, 3]
// The view from the night desk is oblique. Leave room for the lamp and
// thread the distant winches above the sheet. Depth is relative to the
// nearest bell. Keep the same logical seats and stereo order in both sets.
const nightMoorings = [
  [0.206, 0.302, 0.36],
  [0.254, 0.413, 0.166],
  [0.329, 0.269, 0.238],
  [0.467, 0.42, 0.214],
  [0.577, 0.326, 0.168],
  [0.747, 0.523, 0.38],
  [0.862, 0.557, 1.0],
] as const
export function berth(index: number, self: number) {
  return index === self ? -1 : order[index < self ? index : index - 1]
}
export function panFor(slot: number) {
  return slot < 0 ? 0 : (moorings[slot][0] - 0.5) * 2.45
}

export interface Pose {
  slot: number
  x: number
  y: number
  size: number
  yaw: number
  roll: number
  depth: number
  /** Seconds since line release, negative if still powered. */
  dropped: number
  pulse: number
  warning: boolean
  rival: boolean
  visible: boolean
}

export type Operator = Pick<Player, 'id' | 'status' | 'total' | 'index'>
const clamp = (x: number) => Math.max(0, Math.min(1, x))
export class Moorings {
  private roster: Operator[] = []
  private me = -1
  private rival?: string
  private changes = new Map<string, number>()
  private lifts = new Map<string, number>()
  private pulses = new Map<string, number>()
  private previous = new Map<string, number>()
  private warnings = new Set<string>()
  private lastTime = 0
  idleSeats = 8
  poses: Pose[] = []

  reset() {
    this.roster = []
    this.me = -1
    this.rival = undefined
    this.changes.clear()
    this.lifts.clear()
    this.pulses.clear()
    this.previous.clear()
    this.warnings.clear()
    this.poses.length = 0
    this.lastTime = 0
  }

  release(id: string, at: number) {
    if (!this.changes.has(id)) this.changes.set(id, at)
  }

  sync(players: Operator[], self: string, t: number, warnings: Operator[] = [], rival?: string) {
    const seat = players.findIndex((p) => p.id === self)
    let changed =
      this.me !== seat ||
      this.roster.length !== players.length ||
      this.rival !== rival ||
      this.warnings.size !== warnings.length ||
      warnings.some((p) => !this.warnings.has(p.id))
    this.me = seat
    this.roster = players
    this.warnings.clear()
    players.forEach((p) => {
      if (p.status === 'out' && !this.changes.has(p.id)) {
        this.release(p.id, t)
        changed = true
      }
      if (p.total > (this.previous.get(p.id) ?? p.total)) this.pulses.set(p.id, t)
      this.previous.set(p.id, p.total)
    })
    for (const p of warnings) this.warnings.add(p.id)
    this.rival = rival
    return changed
  }

  /** Pose in viewport pixels. Time is on the presentation clock, never the simulation. */
  frame(t: number, width: number, height: number, still: boolean, night = false) {
    const dt = clamp(t - this.lastTime)
    this.lastTime = t
    const narrow = !night && width / height < 3
    const count = this.roster.length || this.idleSeats
    const self = Math.max(0, this.me)
    const mine = this.roster[self]
    const focus = mine?.index ?? 0
    const spread = night ? 1 : narrow ? 1.19 : width < 1040 ? 0.95 : 1
    const unit = night
      ? height * 0.32
      : Math.min(width * (narrow ? 0.108 : 0.082), height * (width < 1020 ? 0.354 : 0.386))
    this.poses.length = 0
    for (let i = 0; i < count; i++) {
      if (i === self) continue
      const slot = berth(i, self)
      const p = this.roster[i]
      const [cx, cy, depth] = (night ? nightMoorings : moorings)[slot]
      const phase = slot * 7.327 + 3.1
      const time = still ? 0 : t
      const age = t - (this.changes.get(p?.id) ?? Infinity)
      const dropped = still && age >= 0 ? 2 : age
      const drop = Math.max(0, dropped)
      const size = unit * depth
      const aim = p ? Math.tanh((p.index - focus) / 28) : 0
      const prior = p ? (this.lifts.get(p.id) ?? 0) : 0
      const lift = still ? 0 : prior + (aim - prior) * (1 - Math.exp(-dt * 2.2))
      if (p) this.lifts.set(p.id, lift)
      const sway = Math.sin(phase + time * 0.61) * 0.025 + Math.cos(time * 0.33 - slot) * 0.013
      const x = width * (0.5 + (cx - 0.5) * spread) + size * sway
      const bob = 0.038 * Math.sin(time * 0.8 + phase) + 0.011 * Math.cos(time * 1.29 + slot)
      const y =
        height * (cy + (narrow ? 0.102 : 0) - lift * (slot === 0 || slot === 6 ? 0.032 : 0.065)) +
        size * bob +
        height * (1.03 * drop ** 1.83 - 0.09 * drop)
      const yaw = (0.5 - cx) * 0.78 + 0.082 * Math.sin(time * 0.5 + phase)
      const roll = sway * 0.62 + (slot % 2 ? -1 : 1) * Math.min(0.65, drop * 0.28)
      const pulse = still ? 0 : Math.exp(-Math.max(0, t - (this.pulses.get(p?.id) ?? -10)) * 14)
      this.poses.push({
        slot,
        x,
        y,
        size,
        depth,
        yaw,
        roll,
        dropped,
        pulse,
        rival: !!p && p.id === this.rival,
        warning: this.warnings.has(p?.id),
        visible: y < height + size * 1.12 && dropped < 1.5,
      })
    }
    return this.poses
  }
}
