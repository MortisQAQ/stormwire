import { maxPackBytes, parsePack, parsePackFile, type Pack } from '../core/pack.ts'
import { isDifficulty, isPace, levels, type Difficulty } from '../core/bots.ts'
import type { ClientMod } from '../mods/api.ts'

export class Library {
  readonly builtin: Pack[]
  private custom: Pack[] = []
  private selected: string
  settings = {
    mods: {} as Record<string, boolean>,
    skill: 1 as Difficulty,
    pace: levels[1] as number,
    muted: false,
    volume: 68,
    weather: 44,
    music: 36,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    quality: 1,
    night: true,
    call: 'OP' + Math.floor(100 + Math.random() * 900),
  }
  constructor(builtin: Pack[], mods: ClientMod[]) {
    this.builtin = builtin
    this.selected = builtin[0].id
    this.settings.mods = Object.fromEntries(mods.map((m) => [m.id, m.enabledByDefault]))
    try {
      const data = JSON.parse(localStorage.getItem('stormwire:v1') || 'null')
      if (!data || typeof data !== 'object') return
      let selected = data.selected
      if (Array.isArray(data.custom))
        for (const raw of data.custom.slice(0, 24)) {
          try {
            const p = parsePack(raw)
            // A new shipped pack must never overwrite a player's older workshop copy.
            const bundled = builtin.find((item) => item.id === p.id)
            if (bundled && JSON.stringify(bundled) !== JSON.stringify(p)) {
              let suffix = 1
              const occupied = (id: string) =>
                this.all.some((item) => item.id === id) ||
                data.custom
                  .slice(0, 24)
                  .some(
                    (item: unknown) =>
                      item && typeof item === 'object' && 'id' in item && item.id === id,
                  )
              do {
                p.id = bundled.id.slice(0, 30) + '-local-' + suffix++
              } while (occupied(p.id))
              if (data.selected === bundled.id) selected = p.id
            }
            if (!this.all.some((old) => old.id === p.id)) this.custom.push(p)
          } catch {}
        }
      // Move the old default to the new campaign once. Retain explicit workshop choices.
      if ((data.edition === 2 || selected !== 'north-coast') && this.all.some((p) => p.id === selected))
        this.selected = selected
      const s = this.settings
      for (const { id } of mods) if (typeof data.mods?.[id] === 'boolean') s.mods[id] = data.mods[id]
      if (isDifficulty(data.skill)) s.skill = data.skill
      s.pace = isPace(data.pace) ? data.pace : levels[s.skill]
      for (const v of ['muted', 'reduced', 'night'] as const)
        if (typeof data[v] === 'boolean') s[v] = data[v]
      for (const v of ['volume', 'weather', 'music'] as const)
        if (Number.isFinite(data[v])) s[v] = Math.min(100, Math.max(0, data[v]))
      if ([1, 0.65, 2].includes(data.quality)) s.quality = data.quality
      if (typeof data.call === 'string' && /^[a-zA-Z0-9_-]{1,12}$/.test(data.call)) s.call = data.call
    } catch {}
  }
  get all() {
    return this.builtin.concat(this.custom)
  }
  get pack() {
    return this.all.find((p) => p.id === this.selected) ?? this.builtin[0]
  }
  save() {
    try {
      localStorage.setItem(
        'stormwire:v1',
        JSON.stringify({ ...this.settings, edition: 2, selected: this.selected, custom: this.custom }),
      )
      return true
    } catch {
      return false
    }
  }
  choose(id: string) {
    if (!this.all.some((p) => p.id === id)) throw Error('找不到题库')
    this.selected = id
    return this.save()
  }
  remove(id: string) {
    this.custom = this.custom.filter((p) => p.id !== id)
    if (this.selected === id) this.selected = this.builtin[0].id
    return this.save()
  }
  install(content: string) {
    const p = parsePackFile(content)
    const old = this.all.find((x) => x.id === p.id)
    if (old) {
      if (JSON.stringify(old) !== JSON.stringify(p))
        throw Error('题库 ID 已存在，请更换 id 或先移除旧版')
      return this.choose(p.id)
    }
    if (this.custom.length >= 24) throw Error('自定义题库已满，请先移除一包')
    this.custom.push(p)
    return this.choose(p.id)
  }
  export(id: string) {
    const pack = this.all.find((p) => p.id === id)
    if (!pack) return
    const pretty = JSON.stringify(pack, null, 2)
    const text = new TextEncoder().encode(pretty).length <= maxPackBytes ? pretty : JSON.stringify(pack)
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = pack.id + '.json'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 3000)
  }
}

export type Settings = Library['settings']
