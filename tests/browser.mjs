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
  window.breakers = []
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (this.buffer) {
      const duration = this.buffer.duration
      if (Math.abs(duration - 1.54) < 0.01 && this.playbackRate.value >= 0.975)
        window.samples.push(args[1])
      if (Math.abs(duration - 1.717) < 0.01) window.breakers.push(args[0])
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

async function chase() {
  const initialCount = connections.length
  const p = await tab(game, { width: 1440, height: 810 }, monitorInput)
  await action(p, 'skill')
  await p.fill('#pace-range', '111')
  await action(p, 'accept-pace')
  await p.reload()
  assert.match(await p.locator('.dial-label').innerText(), /111 WPM/)
  const selectSpeed = () => p.locator('[data-go=pace][data-id="3"]')
  await selectSpeed().click()
  assert.equal(await selectSpeed().getAttribute('aria-pressed'), 'true')
  await p.reload()
  await p.waitForSelector('[data-go="pace"][data-id="3"][aria-pressed="true"]')
  await p.evaluate(() => document.fonts.ready)
  await shot(p, 'chase-home')
  const sizes = [
    [320, 640],
    [390, 844],
    [640, 800],
    [800, 450],
    [1024, 576],
    [1440, 810],
  ]
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(115)
    assert.ok(
      await p.evaluate(() => {
        const rect = (s) => document.querySelector(s).getBoundingClientRect()
        const intersect = (a, b) =>
          a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
        const dial = rect('.tuner')
        return !intersect(rect('.homecopy'), dial) && !intersect(rect('.baseline'), dial)
      }),
      'Pace buttons and title must not cover the actions at ' + width,
    )
    if (width === 390) await shot(p, 'chase-mobile')
  }
  await action(p, 'help')
  assert.match(await p.locator('#modal').innerText(), /连对 20 字/)
  await escape(p)
  await pressEnter(p)
  await p.waitForSelector('.chase.ready')
  const text = await prompt(p)
  assert.ok(text.length >= 600 && text.length < 700)
  await p.keyboard.type('zzz')
  assert.equal(await count(p), 0)
  await live(p)
  assert.equal(await p.locator('.station').count(), 8)
  assert.equal(await p.locator('.gate').count(), 4)
  const type = async (end, delay = 7) => {
    const i = await count(p)
    await p.keyboard.type(text.slice(i, end), { delay })
    assert.equal(await count(p), end)
    assert.equal(await p.locator('.current').textContent(), text[end])
  }
  await type(18, 35)
  await p.keyboard.type(wrong(text[18]).repeat(2))
  assert.equal(await p.locator('#lamps .off').count(), 2)
  assert.equal(await count(p), 18)
  await p.keyboard.type(wrong(text[18]))
  assert.ok((await count(p)) >= 12 && (await count(p)) < 18)
  assert.match(await p.locator('#guide').innerText(), /过载/)
  await type(40)
  await p.keyboard.type(wrong(text[40]))
  await type(59)
  assert.equal(await p.locator('#lamps .off').count(), 1)
  await type(60)
  assert.equal(await p.locator('#lamps .off').count(), 0)
  await shot(p, 'chase-typing')
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(100)
    assert.ok(
      await p.evaluate(() => {
        const q = (s) => document.querySelector(s)
        const view = q('#monitor').getBoundingClientRect()
        const nodes = document.querySelectorAll(
          '.current,.station,.gate-status,.advantage,#timer,#lamps,#speed,#typed, .focus-row',
        )
        return (
          [...nodes].every((n) => {
            const r = n.getBoundingClientRect()
            return (
              r.top >= view.top - 1 &&
              r.left >= view.left - 1 &&
              r.right <= view.right + 1 &&
              r.bottom <= view.bottom + 1
            )
          }) &&
          q('#phrase').scrollWidth <= q('#phrase').clientWidth + 1 &&
          q('.focus-row .current') !== null
        )
      }),
      'Clipped game at ' + width,
    )
    assert.equal(await p.locator('.current').textContent(), text[60])
    if (width === 390) await shot(p, 'chase-phone')
  }
  await escape(p)
  const before = await p.locator('.chase').innerText()
  await p.keyboard.type('zzz')
  await p.waitForTimeout(350)
  assert.equal(await p.locator('.chase').innerText(), before)
  await escape(p)
  for (let n = 1; n <= 3; n++) {
    const i = text.indexOf(' ', Math.round((text.length * n) / 4) - 1) + 1
    await type(i)
    assert.equal(await p.locator('.chase').getAttribute('data-stage'), String(n + 1))
    assert.equal(await p.locator('.station.out').count(), n * 2)
    assert.equal(await prompt(p), text)
    await p.keyboard.type(text[i])
    assert.equal(await count(p), i + 1)
    await shot(p, 'cut-' + n)
    if (n === 3) {
      await p.setViewportSize({ width: 320, height: 640 })
      await p.waitForTimeout(160)
      assert.equal(await p.locator('.headtohead .station:visible').count(), 2)
      assert.ok(await p.locator('.duel-meter').isVisible())
      await shot(p, 'duel-phone')
      await p.setViewportSize({ width: 1440, height: 810 })
    }
  }
  await p.keyboard.type(text.slice(await count(p)), { delay: 8 })
  await p.waitForSelector('.result')
  assert.match(await p.locator('.row.self').innerText(), /冠军/)
  await p.waitForTimeout(350)
  await shot(p, 'chase-finish')
  const measured = await p.evaluate(() => ({
    count: window.samples.length,
    loops: window.clips.length,
    dropouts: window.breakers,
    keys: window.keys.sort((a, b) => a - b),
  }))
  assert.equal(measured.dropouts.length, 7)
  assert.equal(measured.loops, 3)
  assert.ok(measured.count >= text.length)
  assert.equal(await p.locator('.standings .row').count(), 8)
  assert.equal(connections.length, initialCount)
  console.log('Long course verified, including recovery, rollover, pause and all seven reports.', {
    characters: text.length,
    median: measured.keys[Math.floor(measured.keys.length * 0.5)],
    p95: measured.keys[Math.floor(measured.keys.length * 0.95)],
  })
  await p.close()
}

async function paceLink() {
  const link = new URL(game)
  link.searchParams.set('pace', '112')
  const p = await tab(link.href, { width: 1024, height: 576 }, () => {
    if (localStorage.getItem('stormwire:v1')) return
    localStorage.setItem(
      'stormwire:v1',
      JSON.stringify({ skill: 2, selected: 'north-coast', edition: 2, quality: 0.65 }),
    )
  })
  assert.match(await p.locator('.dial-label').innerText(), /112 WPM/)
  assert.match(await p.locator('[data-go=packs]').innerText(), /风暴求救/)
  await action(p, 'sound')
  assert.match(await p.locator('.dial-label').innerText(), /112 WPM/)
  await pressEnter(p)
  const t = await live(p)
  assert.ok(t.length > 600)
  await p.keyboard.type(t.slice(0, 17), { delay: 55 })
  await p.waitForTimeout(700)
  assert.equal(await count(p), 17)
  assert.equal(await p.locator('.current').textContent(), t[17])
  link.searchParams.set('pack', 'midwatch')
  await p.goto(link.href)
  assert.match(await p.locator('[data-go=packs]').innerText(), /深海长局/)
  assert.match(await p.locator('.subtitle').innerText(), /986 字/)
  assert.match(await p.locator('.dial-label').innerText(), /112 WPM/)
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [800, 450],
    [1024, 576],
  ]) {
    await p.setViewportSize({ width, height })
    await action(p, 'packs')
    await p.waitForSelector('.pack.selected .use:focus')
    assert.ok(
      await p.evaluate(() => {
        const modal = document.querySelector('#modal')
        const box = modal.getBoundingClientRect()
        const actions = [...modal.querySelectorAll('.sample + .bar button')]
        return (
          actions.length === 2 &&
          modal.scrollWidth <= modal.clientWidth + 1 &&
          actions.every(
            (button) =>
              button.getBoundingClientRect().bottom <= box.bottom + 1 &&
              button.scrollWidth <= button.clientWidth + 1,
          )
        )
      }),
      'Workshop actions must fit at ' + width,
    )
    if (width === 320) await shot(p, 'workshop-narrow')
    await escape(p)
  }
  await action(p, 'sound')
  await pressEnter(p)
  const long = await live(p)
  assert.ok(long.length >= 850 && long.length <= 1100)
  await p.keyboard.type(long.slice(0, 17), { delay: 55 })
  assert.equal(await count(p), 17)
  link.searchParams.delete('pace')
  link.searchParams.set('pack', 'unknown')
  await p.goto(link.href)
  assert.match(await p.locator('[data-go=packs]').innerText(), /短波速练/)
  await p.goto(game)
  await p.waitForSelector('h1')
  assert.match(await p.locator('[data-go=packs]').innerText(), /短波速练/)
  assert.match(await p.locator('[data-go=skill]').innerText(), /强风/)
  await p.close()
  console.log('Both preview distances verified without changing the saved pack or speed')
}

async function workshopUpgrade() {
  const p = await tab(game, { width: 390, height: 844 }, () => {
    if (localStorage.getItem('stormwire:v1')) return
    const local = {
      id: 'midwatch',
      version: 1,
      title: '本地存稿',
      lang: 'en',
      lines: ['carry the lamp', 'please watch the tide', 'take a rope with you to the harbor'],
    }
    localStorage.setItem(
      'stormwire:v1',
      JSON.stringify({
        edition: 2,
        selected: local.id,
        custom: [local, { ...local, id: 'midwatch-local-1', title: '其他存稿' }],
      }),
    )
  })
  for (let i = 0; i < 2; i++) {
    assert.match(await p.locator('[data-go=packs]').innerText(), /本地存稿/)
    await action(p, 'packs')
    assert.match(await p.locator('[data-id=midwatch]').innerText(), /898–1075 字/)
    assert.match(await p.locator('[data-id=midwatch-local-1]').innerText(), /其他存稿/)
    assert.match(await p.locator('.pack.selected').innerText(), /本地存稿/)
    await escape(p)
    if (i === 0) {
      await action(p, 'sound')
      await p.reload()
    }
  }
  await p.close()
  console.log('Local workshop copies survive a new built-in pack with the same ID')
}

async function offline() {
  const initialCount = connections.length
  const page = await tab(game, { width: 1440, height: 810 }, monitorInput)
  await action(page, 'packs')
  await page.locator('[data-go=choose][data-id="north-coast"]').click()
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
  assert.equal(sound.clips.length, 3, 'weather, menu and race scores loop independently')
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
  const included = await page.locator('.pack').count()
  assert.ok(included >= 4)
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
  await page.waitForSelector('.pack.selected .use:focus')
  assert.ok(
    await page.evaluate(() => {
      const box = document.querySelector('.radio-list').getBoundingClientRect()
      const selected = document.querySelector('.pack.selected').getBoundingClientRect()
      return selected.top >= box.top - 1 && selected.bottom <= box.bottom + 1
    }),
    'Reopening the workshop should reveal the selected pack',
  )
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
  assert.equal(await page.locator('.pack').count(), included + 1)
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
  assert.equal(await page.locator('.pack').count(), included + 1)
  await escape(page)
  assert.match(await page.locator('[data-go="packs"]').innerText(), /风暴求救/)
  console.log('Workshop import, export, fork, editor, persistence, enforcement and removal passed')
  await page.close()
}

async function friends() {
  const host = website ? { url: website, close: async () => {} } : await hostGame()
  try {
    const a = await tab(host.url, { width: 1024, height: 576 }, () => {
      // Exercise the game's real copy button without changing the machine clipboard.
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (value) => {
            window.invitation = value
          },
        },
      })
    })
    await action(a, 'packs')
    await a.locator('[data-go=choose][data-id=midwatch]').click()
    await action(a, 'friends')
    assert.ok(
      await a.evaluate(() =>
        ['join', 'create'].every((id) => {
          const r = document.querySelector('[data-go=' + id + ']').getBoundingClientRect()
          const modal = document.querySelector('#modal').getBoundingClientRect()
          return r.bottom <= modal.bottom && r.top >= modal.top
        }),
      ),
    )
    await shot(a, 'connect')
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
      () => document.querySelector('.station:not(.self) .margin')?.textContent === '+4',
    )
    assert.ok(lineA.length >= 850 && lineA.length <= 1100)
    await a.keyboard.type(lineA, { delay: 32 })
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

// Optional, wall-clock check. The browser receives real key presses and the
// match chooses its own seed. Losing the race is a valid outcome.
async function realtime() {
  const pace = Number(process.env.STORMWIRE_TYPING_WPM ?? 108)
  const target = Number(process.env.STORMWIRE_RIVAL_WPM ?? 105)
  assert.ok(Number.isInteger(pace) && pace >= 20 && pace <= 200)
  assert.ok(Number.isInteger(target) && target >= 20 && target <= 160)
  const p = await tab(game, { width: 1440, height: 810 }, monitorInput)
  await action(p, 'skill')
  await p.fill('#pace-range', String(target))
  await action(p, 'accept-pace')
  await pressEnter(p)
  const text = await live(p)
  const start = performance.now()
  let due = start + 300
  const base = 12000 / pace
  let sign = 0,
    leadChanges = 0,
    close = 0,
    observed = 0,
    attempts = 0
  const stamps = new Set([
    Math.floor(text.length * 0.12),
    Math.floor(text.length * 0.4),
    Math.floor(text.length * 0.83),
    text.length - 20,
  ])
  const sleepUntilDue = () => new Promise((r) => setTimeout(r, Math.max(0, due - performance.now())))
  for (let i = 0; i < text.length; i++) {
    await sleepUntilDue()
    const state = await p.evaluate(() => {
      const active = document.querySelector('.chase')
      if (!active) return
      const raw = active.querySelector('.station.tracked .margin')?.textContent || ''
      return {
        pos: parseInt(active.querySelector('#typed').textContent),
        rank: Number(active.dataset.position),
        delta: parseInt(raw.replace('−', '-')) || 0,
      }
    })
    if (!state) break
    assert.equal(state.pos, i)
    if (performance.now() - start > 8000) {
      observed++
      if (Math.abs(state.delta) <= 10) close++
      if (Math.abs(state.delta) >= 2) {
        const leader = state.rank === 1 ? 1 : -1
        if (sign && sign !== leader) leadChanges++
        sign = leader
      }
    }
    if (stamps.has(i)) await shot(p, 'realtime-' + i)
    if ([29, 98, 120, 216, 336, 375, 426, 522, 590, 684, 719, 816, 878, 954, 1008, 1050].includes(i)) {
      await p.keyboard.press(wrong(text[i]))
      due += base * 1.55
      await sleepUntilDue()
    }
    await p.keyboard.press(text[i] === ' ' ? 'Space' : text[i])
    due += base * (1 + 0.11 * Math.sin(i * 0.052) + 0.09 * Math.cos(i * 0.178))
    attempts++
  }
  await p.waitForSelector('.result')
  const seconds = (performance.now() - start) / 1000
  await p.waitForTimeout(650)
  const result = await p.locator('.endcopy').innerText()
  const sound = await p.evaluate(() => ({
    shots: window.breakers.length,
    keys: window.keys.sort((a, b) => a - b),
  }))
  assert.ok(sound.shots > 0 && sound.shots <= 7)
  assert.ok(attempts > 0)
  await shot(p, 'realtime-result')
  console.log('Real-time test', {
    pace,
    target,
    characters: text.length,
    attempts,
    seconds: +seconds.toFixed(2),
    leadChanges,
    trackedWithinTen: Math.round((100 * close) / Math.max(1, observed)) + '%',
    reports: sound.shots,
    median: sound.keys[Math.floor(sound.keys.length * 0.5)],
    p95: sound.keys[Math.floor(sound.keys.length * 0.95)],
    result,
  })
  await p.close()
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
  await pressEnter(page)
  const line = await live(page)
  await page.keyboard.type(line.slice(0, 12))
  assert.equal(await count(page), 12)
  assert.equal(await page.locator('.current').textContent(), line[12])
  await shot(page, 'webgl-race')
  await escape(page)
  await page.locator('#modal [data-go=exit]').click()
  await action(page, 'settings')
  await page.locator('#quality').selectOption('0.65')
  await page.waitForSelector('body:not(.online-gpu)')
  await page.locator('#quality').selectOption('2')
  await page.waitForSelector('body.online-gpu')
  await page.close()
  console.log('Forced WebGL2, energy-saving and renderer switching verified')
}

const cases = {
  chase,
  paceLink,
  workshopUpgrade,
  offline,
  workshop,
  friends,
  layouts,
  ...(process.argv.includes('gpu') ? { gpu } : {}),
  ...(process.argv.includes('realtime') ? { realtime } : {}),
}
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
