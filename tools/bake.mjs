// Bake the original Three.js cabinet only. The weather, controls, gauge and
// lamps remain independent. The radio always stays playable without WebGL.
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { writeFile } from 'node:fs/promises'
const { outputFiles } = await build({
  stdin: {
    contents: `
  import { createRadio } from './src/art/radio.ts'
  const c=document.querySelector('canvas')
  const radio=createRadio(c,true)
  radio.resize(2400,1020,1,0,1.24)
  radio.render(0,0,0,0,true)
  window.frame=c.toDataURL('image/webp',.935)
  `,
    loader: 'ts',
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
})
const browser = await chromium.launch({ headless: true, executablePath: process.env.PW_EXECUTABLE_PATH })
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e.message))
  await page.setContent('<canvas></canvas>')
  await page.addScriptTag({ content: outputFiles[0].text })
  const frame = await page.evaluate(() => window.frame)
  if (!frame?.startsWith('data:image/webp;base64,') || frame.length < 100000)
    throw Error('WebGL2 is needed to bake the radio')
  await writeFile('assets/receiver.webp', Buffer.from(frame.split(',')[1], 'base64'))
  console.log('3D receiver baked for software renderers')
} finally {
  await browser.close()
}
