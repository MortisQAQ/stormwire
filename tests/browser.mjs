import { chromium } from 'playwright-core'
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { hostGame } from './host.mjs'

const artifactDir = process.env.PW_ARTIFACT_DIR
const shot = async (page, name) => {
  if (!artifactDir) return
  await mkdir(artifactDir, { recursive: true })
  await page.screenshot({
    path: path.join(artifactDir, 'sw-' + name + '.jpg'),
    quality: 91,
    timeout: 30000,
  })
}
// Remote smoke tests are opt-in. A normal test run stays entirely on this machine.
const website = process.env.STORMWIRE_TEST_URL
const game = website || pathToFileURL(path.resolve('build/index.html')).href
const launch = () =>
  chromium.launch({
    headless: true,
    executablePath: process.env.PW_EXECUTABLE_PATH,
    args:
      process.env.PW_LOW_MEMORY && !process.argv.includes('gpu')
        ? ['--disable-gpu', '--renderer-process-limit=2', '--js-flags=--max-old-space-size=96']
        : [],
  })
const errors = []
const connections = []
let browser
async function tab(url = game, viewport = { width: 1280, height: 720 }, prepare) {
  const page = await browser.newPage({ viewport })
  page.setDefaultTimeout(website ? 45000 : 18000)
  page.on('pageerror', (error) => {
    errors.push(error.message)
    console.error(error.message)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 180))
  })
  page.on('request', (req) => {
    if (url === game && req.url().startsWith('http') && (!website || !req.isNavigationRequest()))
      errors.push('Unexpected network request from single-player game')
  })
  page.on('websocket', (socket) => connections.push(socket.url()))
  if (prepare) await page.addInitScript(prepare)
  await page.goto(url)
  await page.waitForSelector('h1')
  await page.evaluate(() => document.fonts.ready)
  return page
}
const action = (p, id) =>
  p
    .locator('[data-go="' + id + '"]')
    .first()
    .click()
const prompt = (p) => p.locator('#phrase').getAttribute('aria-label')
const live = async (p) => {
  await p.waitForSelector('.heat:not(.ready) #phrase')
  return prompt(p)
}
const count = async (p) => Number((await p.locator('#typed').innerText()).split('/')[0])
const wrong = (char) => (char === 'z' ? 'q' : 'z')
const escape = (p) => p.keyboard.press('Escape')
const pressEnter = (p) => p.keyboard.press('Enter')
const checkPhrase = async (p) => {
  const dimensions = await p.locator('#phrase').evaluate((el) => ({
    displayed: el.textContent,
    raw: el.getAttribute('aria-label'),
    contained: el.offsetHeight <= el.parentElement.clientHeight && el.scrollWidth <= el.clientWidth + 1,
  }))
  assert.equal(dimensions.displayed, dimensions.raw)
  assert.ok(dimensions.contained)
}

function monitorInput() {
  // Diagnostic instrumentation in Playwright only. The time ends when the DOM
  // exposes the new cursor, before GPU composition or physical display scanout.
  window.keys = []
  window.clips = []
  window.samples = []
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (this.buffer) {
      const duration = this.buffer.duration
      if (duration > 1 && duration < 2) window.samples.push(args[1])
      if (this.loop) window.clips.push(duration)
    }
    return start.apply(this, args)
  }
  addEventListener(
    'keydown',
    (e) => {
      if (!/^[a-z ]$/i.test(e.key) || e.repeat || !document.querySelector('.heat:not(.ready)')) return
      const start = performance.now()
      const typed = document.querySelector('#typed')
      const old = typed.textContent
      const obs = new MutationObserver(() => {
        if (typed.textContent !== old)
          window.keys.push(Math.round((performance.now() - start) * 100) / 100)
        obs.disconnect()
      })
      obs.observe(typed, { characterData: true, subtree: true, childList: true })
      setTimeout(() => obs.disconnect(), 120)
    },
    { capture: true },
  )
}

async function offline() {
  const initialCount = connections.length
  const page = await tab(game, { width: 1440, height: 810 }, monitorInput)
  await page.locator('[data-go="solo"]').waitFor()
  await page.waitForTimeout(420)
  await shot(page, 'title')
  await pressEnter(page)
  await page.waitForSelector('.heat.ready')
  const first = await prompt(page)
  await page.keyboard.type('zzz')
  assert.equal(await count(page), 0)
  await live(page)
  assert.equal(await page.locator('.racer').count(), 8)
  assert.equal(await page.locator('.racer small').count(), 7)
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Control+v')
  await page.keyboard.press('9')
  await page.evaluate(() => {
    for (const params of [
      { key: '你', isComposing: true },
      { key: 'Process' },
      { key: 'q', repeat: true },
    ]) {
      dispatchEvent(new KeyboardEvent('keydown', params))
    }
    document
      .querySelector('#keys')
      .dispatchEvent(
        new InputEvent('input', { inputType: 'insertFromPaste', data: 'abc', bubbles: true }),
      )
  })
  assert.equal(await count(page), 0)
  assert.equal(await page.locator('#lamps .off').count(), 0)
  await page.keyboard.type(first.slice(0, 2).toUpperCase())
  await page.keyboard.type(wrong(first[2]))
  assert.equal(await count(page), 2)
  assert.equal(await page.locator('#lamps .off').count(), 1)
  await shot(page, 'mistake')
  await escape(page)
  assert.equal(await page.locator('#dialog-title').innerText(), '比赛暂停')
  const frozen = await page.locator('#content').innerText()
  await page.waitForTimeout(1100)
  assert.equal(await page.locator('#content').innerText(), frozen)
  await escape(page)
  await page.waitForSelector('#modal', { state: 'detached' })
  await page.keyboard.type(first.slice(2, 10), { delay: 75 })
  assert.equal(await count(page), 10)
  await shot(page, 'race')
  await page.keyboard.type(first.slice(10), { delay: 23 })
  await page.waitForSelector('.pass')
  await shot(page, 'pass')
  let total = first.length
  for (const round of [2, 3]) {
    const line = await live(page)
    assert.equal(await page.locator('#lamps .off').count(), 0)
    assert.equal(await page.locator('.racer').count(), round === 2 ? 4 : 2)
    await checkPhrase(page)
    await page.keyboard.type(line.slice(0, 12), { delay: 45 })
    assert.equal(await count(page), 12)
    if (round === 3) await shot(page, 'duel')
    await page.keyboard.type(line.slice(12), { delay: 24 })
    total += line.length
  }
  assert.match(await page.locator('.endcopy h2').innerText(), /守住/)
  assert.match(await page.locator('.row.self').innerText(), /冠军/)
  await page.waitForTimeout(400)
  await shot(page, 'victory')
  const sound = await page.evaluate(() => ({
    clips: window.clips,
    samples: window.samples.length,
    keys: window.keys.sort((a, b) => a - b),
  }))
  console.log('PVE completed', {
    total,
    loopSeconds: sound.clips,
    samples: sound.samples,
    observed: sound.keys.length,
    median: sound.keys[Math.floor(sound.keys.length * 0.5)],
    p95: sound.keys[Math.floor(sound.keys.length * 0.95)],
  })
  assert.equal(sound.clips.length, 2, 'both weather and score must loop')
  assert.ok(sound.samples >= total - 3, 'mechanical samples must actually be used')
  await pressEnter(page)
  const again = await live(page)
  await page.keyboard.type(wrong(again[0]).repeat(3))
  assert.match(await page.locator('.endcopy h2').innerText(), /断讯/)
  assert.match(await page.locator('.endcopy p').innerText(), /3 次失误/)
  await action(page, 'exit')
  await action(page, 'friends')
  if (website) assert.match(await page.locator('#modal').innerText(), /英文呼号|下载玩家包/)
  else assert.match(await page.locator('#modal').innerText(), /离线版/)
  assert.equal(connections.length, initialCount, 'Solo play must not open a room connection')
  await escape(page)
  await page.close()
}

async function workshop() {
  const page = await tab()
  await action(page, 'settings')
  await page.locator('#music').fill('19')
  await page.locator('#reduced').check()
  await page.locator('#quality').selectOption('0.65')
  await escape(page)
  await action(page, 'packs')
  await page.locator('#pack-file').setInputFiles('examples/cold-front.json')
  await page.waitForSelector('#modal', { state: 'detached' })
  await page.reload()
  assert.match(await page.locator('.subtitle').innerText(), /7 轮/)
  assert.match(await page.locator('[data-go="packs"]').innerText(), /冷锋挑战/)
  await action(page, 'settings')
  assert.equal(await page.locator('#music').inputValue(), '19')
  assert.ok(await page.locator('#reduced').isChecked())
  assert.equal(await page.locator('#quality').inputValue(), '0.65')
  await escape(page)
  await action(page, 'packs')
  await shot(page, 'workshop')
  const downloaded = page.waitForEvent('download')
  await page.locator('.pack.selected [data-go="export"]').click()
  const mod = JSON.parse(await readFile(await (await downloaded).path(), 'utf8'))
  assert.deepEqual(mod, JSON.parse(await readFile('examples/cold-front.json', 'utf8')))
  await page.locator('#pack-file').setInputFiles({
    name: 'rejected.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...mod, script: 'no' })),
  })
  await page.waitForSelector('#notice:not(:empty)')
  assert.equal(await page.locator('.pack').count(), 3)
  await page.locator('.pack.selected [data-go="fork"]').click()
  assert.equal(await page.locator('#format').inputValue(), 'attrition')
  assert.equal(await page.locator('#correction').inputValue(), 'line')
  await page.locator('#title').fill('海风训练')
  await page.locator('#format').selectOption('knockout')
  await page.locator('#correction').selectOption('word')
  await page.locator('#limit').selectOption({ label: '2 次' })
  await page.locator('#sentences').fill('only one line')
  await action(page, 'savepack')
  await page.waitForSelector('#notice:not(:empty)')
  await page
    .locator('#sentences')
    .fill(['leave port now', 'stand by for the signal', 'send your location to the coast'].join('\n'))
  await shot(page, 'editor')
  await action(page, 'savepack')
  await page.waitForSelector('#modal', { state: 'detached' })
  await pressEnter(page)
  assert.equal(await live(page), 'leave port now')
  await page.keyboard.type('leave poz')
  assert.equal(await count(page), 6)
  assert.equal(await page.locator('#lamps i').count(), 2)
  await page.keyboard.type('z')
  await page.waitForSelector('.result')
  await action(page, 'exit')
  await action(page, 'packs')
  await page.locator('.pack.selected [data-go="remove"]').click()
  await action(page, 'confirm')
  assert.equal(await page.locator('.pack').count(), 3)
  await escape(page)
  assert.match(await page.locator('[data-go="packs"]').innerText(), /风暴海岸/)
  console.log('Workshop import, export, fork, editor, persistence, enforcement and removal passed')
  await page.close()
}

async function friends() {
  const host = website ? { url: website, close: async () => {} } : await hostGame()
  try {
    const a = await tab(host.url, { width: 1024, height: 680 }, () => {
      // Exercise the game's real copy button without changing the machine clipboard.
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (value) => {
            window.invitation = value
          },
        },
      })
    })
    await action(a, 'friends')
    await a.fill('#call', 'Alice')
    await action(a, 'create')
    const code = await a.locator('.code').innerText()
    assert.match(code, /^[A-Z0-9]{5}$/)
    assert.ok(await a.locator('[data-go="start"]').isDisabled())
    await action(a, 'invite')
    const invite = await a.evaluate(() => window.invitation)
    const expected = new URL(host.url)
    expected.search = ''
    expected.hash = 'room=' + code
    assert.equal(invite, expected.href)
    const b = await tab(invite, { width: 1024, height: 680 }, () => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined })
    })
    assert.equal(await b.locator('#code').inputValue(), code)
    await b.fill('#call', 'ALICE')
    await action(b, 'join')
    await b.waitForSelector('#notice:not(:empty)')
    await b.fill('#call', 'Bob')
    await action(b, 'join')
    await b.waitForSelector('.code')
    if (website && process.env.STORMWIRE_TEST_WIRE)
      assert.equal(connections.at(-1), process.env.STORMWIRE_TEST_WIRE)
    await action(b, 'invite')
    assert.equal(await b.locator('#invite-link').inputValue(), invite)
    await escape(b)
    await a.waitForSelector('[data-go="start"]:enabled')
    await a.waitForSelector('.seat:not(.empty):nth-child(2)')
    assert.match(await a.locator('.seat:nth-child(2)').innerText(), /Bob/)
    assert.equal(await b.locator('.seat:not(.empty)').count(), 2)
    assert.match(await b.locator('.seat:first-child').innerText(), /Alice/)
    await shot(a, 'room')
    await action(a, 'start')
    const [lineA, lineB] = await Promise.all([live(a), live(b)])
    assert.equal(lineA, lineB)
    await b.keyboard.type(lineA.slice(0, 4))
    await a.waitForFunction(
      () => document.querySelector('.racer:not(.self) .racer-name b')?.textContent !== '0%',
    )
    await a.keyboard.type(lineA, { delay: 30 })
    await Promise.all([a.waitForSelector('.result'), b.waitForSelector('.result')])
    assert.match(await a.locator('.row.self').innerText(), /冠军/)
    assert.match(await b.locator('.row:not(.self)').innerText(), /Alice.*冠军/s)
    assert.match(await b.locator('.endcopy p').innerText(), /第 2 名/)
    await shot(b, 'peer')
    await action(a, 'return')
    assert.equal(await b.locator('.code').innerText(), code)
    await action(a, 'start')
    await Promise.all([live(a), live(b)])
    await escape(a)
    await a.locator('#modal [data-go="exit"]').click()
    await b.waitForSelector('.result')
    assert.match(await b.locator('.row.self').innerText(), /冠军/)
    await action(b, 'return')
    await b.waitForSelector('.seat.self')
    assert.equal(await b.locator('.seat:not(.empty)').count(), 1)
    assert.match(await b.locator('.seat.self').innerText(), /房主/)
    await a.close()
    await b.close()
    console.log(
      'PVP verified with two isolated clients, copy and fallback invites, two games and host migration',
    )
  } finally {
    await host.close()
  }
}

async function layouts() {
  const page = await tab(game, { width: 1080, height: 680 })
  const checkPanel = async () => {
    const outside = await page.evaluate(() => {
      const monitor = document.querySelector('#monitor').getBoundingClientRect()
      const bad = []
      if (
        monitor.left < 0 ||
        monitor.top < 0 ||
        monitor.right > innerWidth ||
        monitor.bottom > innerHeight
      )
        bad.push('monitor')
      for (const n of document.querySelectorAll(
        '#content button,#content h1,#board .racer,.standings .row,#phrase,.target',
      )) {
        const r = n.getBoundingClientRect()
        if (
          r.left < monitor.left - 1 ||
          r.right > monitor.right + 1 ||
          r.top < monitor.top - 1 ||
          r.bottom > monitor.bottom + 1
        )
          bad.push(n.textContent)
      }
      return bad
    })
    assert.deepEqual(outside, [])
  }
  const sizes = [
    [390, 844],
    [320, 640],
    [640, 800],
    [800, 450],
    [1024, 768],
    [1920, 780],
  ]
  await action(page, 'settings')
  await page.locator('#mod-amber').check()
  await page.locator('#reduced').check()
  await escape(page)
  await page.waitForSelector('#monitor.amber')
  await shot(page, 'amber')
  await page.reload()
  await page.waitForSelector('#monitor.amber')
  await action(page, 'settings')
  await page.locator('#mod-amber').uncheck()
  await escape(page)
  await page.waitForSelector('#monitor:not(.amber)')
  await action(page, 'packs')
  const mod = {
    id: 'long-text',
    title: '超长标题与超长的英文输入需要保持清晰可见',
    version: 1,
    lang: 'en',
    lines: [
      'abcdefghijklmnop abcdefghijklmnop abcdefghijklmnop abcdefghijklmnop abcdefgh',
      'long waves are breaking along the northern coast as a tug approaches at dawn',
      'we are sending short messages as the old lighthouse appears through the gale',
    ],
  }
  assert.ok(mod.lines.every((line) => line.length === 76))
  await page.locator('#pack-file').setInputFiles({
    name: 'long.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(mod)),
  })
  await page.waitForSelector('#modal', { state: 'detached' })
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(100)
    await checkPanel()
  }
  await pressEnter(page)
  const text = await live(page)
  await page.keyboard.type(text.slice(0, 7))
  assert.match(await page.locator('#guide').innerText(), /连续正确/)
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(120)
    await checkPhrase(page)
    await checkPanel()
    if (width === 390) await shot(page, 'narrow')
  }
  await page.keyboard.type(wrong(text[7]).repeat(3))
  await page.waitForSelector('.result')
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(110)
    await checkPanel()
  }
  await page.close()
  console.log('Mods, long prompts and standings verified in ' + sizes.length + ' viewport sizes')
}

async function gpu() {
  const page = await tab(game, { width: 840, height: 500 }, () => {
    localStorage.setItem('stormwire:v1', JSON.stringify({ quality: 2, reduced: true }))
  })
  await page.waitForSelector('body.online-gpu')
  await page.waitForTimeout(450)
  const geometry = await page.locator('#rig').evaluate((canvas) => [canvas.width, canvas.height])
  assert.ok(geometry[0] > 300 && geometry[1] > 200)
  await shot(page, 'webgl')
  await action(page, 'settings')
  await page.locator('#quality').selectOption('0.65')
  await page.waitForSelector('body:not(.online-gpu)')
  await page.locator('#quality').selectOption('2')
  await page.waitForSelector('body.online-gpu')
  await page.close()
  console.log('Forced WebGL2, energy-saving and renderer switching verified')
}

const cases = { offline, workshop, friends, layouts, ...(process.argv.includes('gpu') ? { gpu } : {}) }
try {
  browser = await launch()
  console.log('Chromium', browser.version())
  for (const [name, run] of Object.entries(cases)) {
    if (process.argv.length > 2 && !process.argv.includes(name)) continue
    await run()
  }
  assert.deepEqual(errors, [])
} catch (e) {
  if (browser)
    for (const [i, ctx] of browser.contexts().entries()) {
      const page = ctx.pages()[0]
      if (page) {
        try {
          console.error((await page.locator('body').innerText({ timeout: 1500 })).slice(0, 600))
          await shot(page, 'failure' + i)
        } catch {}
      }
    }
  throw e
} finally {
  await browser?.close()
}
