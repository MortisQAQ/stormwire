import type { ClientMod, GameEvent, ModInstance } from '../mods/api.ts'

/** Local extensions are trusted code. Isolate ordinary bugs so a bad effect
 * cannot abort the next keystroke, and run teardown on toggle or HMR.
 */
export class ModHost {
  private active = new Map<string, ModInstance>()
  private hints = new Map<string, string>()
  private failed = new Set<string>()
  private readonly screen: HTMLElement
  private readonly render: (text: string) => void
  private readonly report: (id: string, error: unknown) => void
  constructor(
    screen: HTMLElement,
    render: (text: string) => void,
    report: (id: string, error: unknown) => void,
  ) {
    this.screen = screen
    this.render = render
    this.report = report
  }
  private hint(id: string, text: string) {
    if (text) this.hints.set(id, Array.from(text).slice(0, 22).join(''))
    else this.hints.delete(id)
    this.render(Array.from(this.hints.values()).join(' · '))
  }
  private remove(id: string) {
    try {
      this.active.get(id)?.dispose?.()
    } catch (e) {
      this.report(id, e)
    }
    this.active.delete(id)
    this.hint(id, '')
  }
  configure(modules: ClientMod[], flags: Record<string, boolean>) {
    for (const mod of modules) {
      const { id } = mod
      if (!flags[id]) {
        this.failed.delete(id)
        if (this.active.has(id)) this.remove(id)
      } else if (!this.active.has(id) && !this.failed.has(id)) {
        try {
          this.active.set(id, mod.activate({ screen: this.screen, hint: (text) => this.hint(id, text) }))
        } catch (e) {
          this.failed.add(id)
          this.remove(id)
          this.report(id, e)
        }
      }
    }
  }
  dispatch(event: GameEvent) {
    const copy = Object.freeze({ ...event })
    for (const [id, mod] of this.active) {
      try {
        mod.onEvent?.(copy)
      } catch (e) {
        this.failed.add(id)
        this.remove(id)
        this.report(id, e)
      }
    }
  }
  dispose() {
    for (const id of this.active.keys()) this.remove(id)
    this.failed.clear()
  }
}
