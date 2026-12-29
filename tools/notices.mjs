import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

// Keep runtime notices inside the standalone HTML as well as the zip file.
// A new bundled dependency without a license file should be reviewed explicitly.
export async function notices(ids) {
  const packages = new Set([
    '@fontsource/barlow-condensed',
    '@fontsource/ibm-plex-mono',
    '@fontsource/special-elite',
    'svelte',
    'three',
    'ws',
  ])
  for (const id of ids) {
    const parts = id.replaceAll('\\', '/').split('node_modules/')
    if (parts.length < 2) continue
    const name = parts.at(-1).match(/^((?:@[^/]+\/)?[^/]+)/)?.[1]
    if (name && !name.startsWith('.')) packages.add(name)
  }
  const sections = ['Stormwire • Third-party runtime notices']
  for (const pkg of Array.from(packages).sort()) {
    const dir = join('node_modules', pkg)
    const metadata = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
    const license = (await readdir(dir)).find((n) => /^licen[sc]e(?:\.(txt|md))?$/i.test(n))
    if (!license) throw Error('No bundled license for ' + pkg)
    const body = await readFile(join(dir, license), 'utf8')
    sections.push(pkg + ' ' + metadata.version + ' (' + metadata.license + ')\n\n' + body.trim())
  }
  return sections.join('\n\n' + '='.repeat(62) + '\n\n') + '\n'
}
