import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { zipSync, unzipSync } from 'fflate'
import assert from 'node:assert/strict'

const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const prefix = 'stormwire-' + version
await mkdir('releases', { recursive: true })

// Explicitly select project files. Never traverse the parent workspace or
// package dependencies, local session data and private build configuration.
async function collect(dir, pattern, output) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = dir + '/' + entry.name
    if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue
    if (entry.isDirectory()) await collect(path, pattern, output)
    else if (entry.isFile() && pattern.test(entry.name)) output.push(path)
  }
}
async function archive(kind, paths, strip = '') {
  const files = {}
  const folder = prefix + '-' + kind + '/'
  for (const path of paths.sort()) {
    assert.ok(!path.includes('..') && path.startsWith(strip))
    const name = folder + path.slice(strip.length)
    const bytes = await readFile(path)
    files[name] = [
      bytes,
      { level: /\.(png|jpg|mp3|webp)$/.test(path) ? 0 : 6, mtime: new Date(2026, 0, 1) },
    ]
  }
  const encoded = zipSync(files)
  const out = 'releases/' + prefix + '-' + kind + '.zip'
  await writeFile(out, encoded)
  const restored = unzipSync(await readFile(out))
  assert.equal(Object.keys(restored).length, paths.length)
  for (const [name, [bytes]] of Object.entries(files)) {
    assert.equal(Buffer.compare(restored[name], bytes), 0, name)
  }
  console.log(
    out + ' · ' + paths.length + ' files · ' + (encoded.length / 1048576).toFixed(2) + ' MiB · verified',
  )
}
const player = [
  'index.html',
  'host.cjs',
  'pack-example.json',
  'chase-example.json',
  'zh-example.json',
  '启动联机.cmd',
  '启动局域网.cmd',
  '游玩说明.txt',
  'LICENSE',
  'THIRD_PARTY_NOTICES.txt',
]
await archive(
  'play',
  player.map((name) => 'build/' + name),
  'build/',
)
const source = [
  'README.md',
  'CONTRIBUTING.md',
  'AGENTS.md',
  'LICENSE',
  'THIRD_PARTY_NOTICES.txt',
  '.gitignore',
  '.gitattributes',
  '.editorconfig',
  '.prettierignore',
  '.prettierrc.json',
  'index.html',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'svelte.config.js',
  'vite.config.ts',
  'wrangler.jsonc',
]
for (const dir of ['src', 'assets', 'tools', 'tests', 'docs', 'schema', 'examples']) {
  await collect(dir, /\.(md|ts|mjs|py|svelte|css|json|webp|mp3|png|jpg|wav|txt)$/, source)
}
await archive('source', source)
