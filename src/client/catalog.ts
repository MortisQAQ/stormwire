import { parsePack, type Pack } from '../core/pack.ts'
import type { ClientMod } from '../mods/api.ts'

// Vite includes reviewed, local files at build time. The standalone HTML has no
// remote registry, dynamic downloads, or JS execution path from an imported pack.
const packs = import.meta.glob('../packs/**/*.json', { eager: true, import: 'default' })
const priority = (pack: Pack) =>
  pack.id === 'odd'
    ? 4
    : pack.id === 'sounding'
      ? 3
      : pack.id === 'ballast'
        ? 2
        : pack.rules?.format === 'chase'
          ? 1
          : 0
export const builtins = Object.values(packs)
  .map(parsePack)
  .sort((a, b) => priority(b) - priority(a))
const modules = import.meta.glob<ClientMod>('../mods/**/*.mod.ts', { eager: true, import: 'default' })
export const mods = Object.values(modules)

for (const entries of [mods, builtins]) {
  const ids = new Set()
  for (const entry of entries) {
    if (!/^[a-z][a-z0-9-]{1,39}$/.test(entry.id) || ids.has(entry.id))
      throw Error('Invalid or duplicate ID ' + entry.id)
    ids.add(entry.id)
  }
}
