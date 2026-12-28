// Rebuild the fallback from exactly the same meshes used on WebGL2.
// The large path-traced cabinet is optional. Its WebP plates ship in git.
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import plan from '../src/art/plan.json' with { type: 'json' }

const index = process.argv.indexOf('--from')
if (index !== -1 || process.argv.includes('--station')) {
  if (index !== -1 && !process.argv[index + 1]) throw Error('Missing directory after --from')
  const dir = resolve(index === -1 ? '.tmp/bake' : process.argv[index + 1])
  await mkdir(dir, { recursive: true })
  if (index === -1) {
    execFileSync(
      process.env.BLENDER_EXE || 'blender',
      [
        '--background',
        '--factory-startup',
        '--python-exit-code',
        '1',
        '--python',
        'tools/station.py',
        '--',
        '--out',
        dir,
        '--shot',
        'all',
        '--device',
        process.env.CYCLES_DEVICE || 'CPU',
      ],
      { stdio: 'inherit', windowsHide: true },
    )
  }
  function encode(sources, output, quality) {
    execFileSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        ...sources.flatMap((f) => ['-i', join(dir, f + '.png')]),
        ...(sources.length > 1 ? ['-filter_complex', 'vstack=inputs=' + sources.length] : []),
        '-c:v',
        'libwebp',
        '-quality',
        String(quality),
        '-compression_level',
        '5',
        output,
      ],
      { stdio: 'inherit', windowsHide: true },
    )
  }
  encode(['station'], 'assets/station.webp', 95)
  encode(
    Array.from({ length: plan.keys.levels }, (_, i) => 'plunger-' + (i + 1)),
    'assets/plungers.webp',
    93,
  )
  encode(['guide'], 'assets/guide.webp', 97)
  encode(
    Array.from({ length: plan.air.frames - 1 }, (_, i) => 'valve-' + (i + 1)),
    'assets/valve.webp',
    94,
  )
  encode(
    Array.from({ length: plan.chime.frames - 1 }, (_, i) => 'chime-' + (i + 1)),
    'assets/chime.webp',
    96,
  )
  console.log('Packed station, carriage, bell, valve and physical key travel')
}

const { outputFiles } = await build({
  stdin: {
    contents: `
      import { createBells } from './src/art/bell.ts'
      import { Moorings } from './src/art/line.ts'
      const canvas=document.createElement('canvas')
      const poses = new Moorings().frame(0,1460,310,true)
      const rig=createBells(canvas,true)
      rig.resize(192*7,256,1)
      const sheet=document.createElement('canvas')
      sheet.width=canvas.width
      sheet.height=canvas.height*3
      const ctx=sheet.getContext('2d')
      for(let i=0;i<3;i++){
        rig.draw(poses.map(p=>({...p, x:(p.slot+.5)*192, y:128, size:160,
            roll:0,warning:i===1,dropped:i===2?0:-1})))
        ctx.drawImage(canvas,0,i*256)
      }
      window.frame=sheet.toDataURL('image/webp',.96)
      rig.dispose()
    `,
    loader: 'ts',
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
})
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PW_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e.message))
  await page.setContent('<canvas></canvas>')
  await page.addScriptTag({ content: outputFiles[0].text })
  const frame = await page.evaluate(() => window.frame)
  if (!frame?.startsWith('data:image/webp;base64,') || frame.length < 35000)
    throw Error('WebGL2 is needed to bake the diving bells')
  await writeFile('assets/bells.webp', Buffer.from(frame.split(',')[1], 'base64'))
  console.log('Baked the seven diving bells with lit, warning and unpowered ports')
} finally {
  await browser.close()
}
