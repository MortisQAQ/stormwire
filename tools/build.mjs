import { build as buildServer } from 'esbuild'
import { build as buildClient } from 'vite'
import { readFile, writeFile, copyFile } from 'node:fs/promises'
import { notices } from './notices.mjs'

// A public build stays separate from the standalone and LAN releases.
const pages = process.argv.includes('--pages')
const output = pages ? '.tmp/pages' : 'build'
const rooms = pages ? process.env.STORMWIRE_ROOM_URL || '' : null
if (rooms) {
  const url = new URL(rooms)
  if (url.protocol !== 'wss:' || rooms !== url.origin + '/wire')
    throw Error('STORMWIRE_ROOM_URL must be wss://your-host/wire without credentials, query or fragment')
}

const modules = new Set()
await buildClient({
  define: { __STORMWIRE_ROOMS__: JSON.stringify(rooms) },
  build: { outDir: output },
  plugins: [
    {
      name: 'stormwire-notices',
      generateBundle(_options, bundle) {
        for (const file of Object.values(bundle)) {
          if (file.type === 'chunk') for (const id of Object.keys(file.modules)) modules.add(id)
        }
      },
    },
  ],
})
const html = await readFile(output + '/index.html', 'utf8')
if (/<script[^>]* src=|<link[^>]*stylesheet/i.test(html))
  throw Error('The client must be a standalone HTML file')

if (!pages) {
  const server = await buildServer({
    entryPoints: ['src/server/host.ts'],
    outfile: 'build/host.cjs',
    target: 'node22',
    bundle: true,
    platform: 'node',
    format: 'cjs',
    minify: true,
    metafile: true,
    external: ['utf-8-validate', 'bufferutil'],
  })
  for (const id of Object.keys(server.metafile.inputs)) modules.add(id)
}
const licenses = await notices(modules)
const text = (await readFile('LICENSE', 'utf8')) + '\n' + licenses
const safe = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const standalone = html.replace(
  '</body>',
  () => '<template id="licenses">' + safe + '</template></body>',
)
await writeFile(output + '/index.html', standalone)
await copyFile('examples/riptide.json', output + '/chase-example.json')
await copyFile('examples/paper-shop.json', output + '/zh-example.json')
if (pages) {
  await writeFile(output + '/.nojekyll', '')
  await copyFile('examples/cold-front.json', output + '/pack-example.json')
  console.log('Static web game in ' + output + (rooms ? ' with online rooms.' : ' (solo only).'))
} else {
  await writeFile('THIRD_PARTY_NOTICES.txt', licenses)
  for (const name of ['THIRD_PARTY_NOTICES.txt', 'LICENSE']) await copyFile(name, 'build/' + name)
  await copyFile('examples/cold-front.json', 'build/pack-example.json')
  await copyFile('docs/PLAY.txt', 'build/游玩说明.txt')

  for (const lan of [false, true]) {
    const script = [
      '@echo off',
      'setlocal',
      'cd /d "%~dp0"',
      'where node.exe >nul 2>nul',
      'if errorlevel 1 (',
      '  echo Install Node.js 22.12 or Node.js 24 or newer, then run this file again.',
      '  pause',
      '  exit /b 1',
      ')',
      lan
        ? 'echo LAN mode: trusted networks only. Listening on all interfaces.'
        : 'echo Open http://127.0.0.1:4317/ in your browser.',
      'set "HOST=' + (lan ? '0.0.0.0' : '127.0.0.1') + '"',
      'set "PORT=4317"',
      'node.exe host.cjs',
      'if errorlevel 1 pause',
      '',
    ].join('\r\n')
    await writeFile('build/' + (lan ? '启动局域网' : '启动联机') + '.cmd', script, 'ascii')
  }
  console.log(
    'Built ' +
      (Buffer.byteLength(standalone) / 1048576).toFixed(2) +
      ' MiB standalone browser game and room server.',
  )
}
