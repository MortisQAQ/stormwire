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
    args: [
      ...(website ? ['--disable-quic'] : []),
      ...(process.env.PW_LOW_MEMORY && !process.argv.includes('gpu')
        ? ['--disable-gpu', '--renderer-process-limit=2', '--js-flags=--max-old-space-size=96']
        : []),
    ],
  })
const errors = []
const connections = []
let browser
async function tab(url = game, viewport = { width: 1280, height: 720 }, prepare, station = false) {
  const page = await browser.newPage({ viewport })
  page.setDefaultTimeout(website ? 45000 : 18000)
  if (website) page.setDefaultNavigationTimeout(120000)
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
  // Preserve the full optical and control suite for the selectable 0.3
  // cabinet. New games, multiplayer and the real-time run use the night desk.
  if (station)
    await page.addInitScript(() => {
      if (!localStorage.getItem('stormwire:v1'))
        localStorage.setItem('stormwire:v1', JSON.stringify({ night: false }))
    })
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
async function resizeView(page, width, height) {
  await page.setViewportSize({ width, height })
  // Resizing GPU buffers can take longer than a fixed timeout. Measure
  // after the browser has delivered resize and composited the new layout.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  )
}
// Every visible character (including an automatic Chinese stop) must have
// the same x coordinate on the copy and on the ribbon. Never put future
// letters into the lower row, even during an IME composition.
const checkPhrase = async (p, wrong = '') => {
  const d = await p.locator('#phrase').evaluate((el) => {
    const original = el.querySelector('.focus-row')
    const imprint = el.querySelector('.imprint')
    const read = (root, selector) =>
      Array.from(root.querySelectorAll(selector), (node) => node.textContent).join('')
    const top = [...original.querySelectorAll('span')]
    const bottom = [...imprint.querySelectorAll('span')]
    const upcoming = [...el.querySelectorAll('.next-copy')]
    const allRows = [original, imprint, ...upcoming]
    const rect = (node) => node.getBoundingClientRect()
    const bounds = rect(el)
    const pos = Number.parseInt(document.querySelector('#typed').textContent, 10)
    return {
      pos,
      start: Number(el.dataset.start),
      end: Number(el.dataset.end),
      raw: el.getAttribute('aria-label'),
      copy: read(original, '.char'),
      printed: read(imprint, '.typed'),
      preview: upcoming.length ? read(upcoming[0], '.char') : '',
      ahead: read(el, '.next-copy .char'),
      upcoming: upcoming.length,
      depth: Number(el.dataset.depth),
      baseline: rect(imprint).top,
      wrong: read(imprint, '.mistake'),
      active: read(original, '.current'),
      cursors: imprint.querySelectorAll('.type-caret').length,
      alignment: Math.max(
        ...bottom.map((n, i) => (top[i] ? Math.abs(rect(n).left - rect(top[i]).left) : Infinity)),
      ),
      stops: read(imprint, '.han-stop'),
      expectedStops: top
        .slice(0, -1)
        .filter((n, i) => i < bottom.length - 1 && n.classList.contains('han-stop'))
        .map((n) => n.textContent)
        .join(''),
      rows: el.querySelectorAll('.type-row').length,
      ordered: allRows.every((line, i) => !i || rect(allRows[i - 1]).bottom <= rect(line).top + 0.2),
      size: [el.scrollWidth, el.clientWidth, el.offsetHeight, el.parentElement.clientHeight],
      contained:
        el.scrollWidth <= el.clientWidth + 1 &&
        el.offsetHeight <= el.parentElement.clientHeight + 1 &&
        top
          .concat(bottom, ...upcoming.map((line) => [...line.querySelectorAll('span')]))
          .every(
            (c) =>
              rect(c).left >= bounds.left - 1 &&
              rect(c).right <= bounds.right + 1 &&
              rect(c).top >= bounds.top - 1 &&
              rect(c).bottom <= bounds.bottom + 1,
          ),
    }
  })
  assert.equal(d.rows, 2)
  assert.ok(d.ordered && d.contained, JSON.stringify(d))
  assert.ok(d.start <= d.pos && d.pos < d.end)
  assert.equal(d.copy, d.raw.slice(d.start, d.end))
  assert.equal(d.ahead, d.raw.slice(d.end, d.end + d.ahead.length))
  assert.ok(d.upcoming <= d.depth)
  if (d.end + d.ahead.length < d.raw.length) assert.equal(d.upcoming, d.depth)
  assert.equal(d.preview, d.raw.slice(d.end, d.end + d.preview.length))
  if (d.end < d.raw.length) assert.ok(d.preview.length)
  assert.equal(d.active, d.raw[d.pos])
  assert.equal(d.printed, d.raw.slice(d.start, d.pos))
  assert.equal(d.stops, d.expectedStops)
  assert.equal(d.cursors, 1)
  assert.equal(d.wrong, wrong)
  assert.ok(d.alignment < 0.35, 'misaligned copy and imprint ' + JSON.stringify(d))
  return d
}

function monitorInput() {
  // Diagnostic instrumentation in Playwright only. The time ends when the DOM
  // exposes the new cursor, before GPU composition or physical display scanout.
  window.keys = []
  window.clips = []
  window.samples = []
  window.arrivals = 0
  window.silenced = 0
  const stop = AudioBufferSourceNode.prototype.stop
  AudioBufferSourceNode.prototype.stop = function (...args) {
    if (Math.abs((this.buffer?.duration ?? 0) - 6.02) < 0.03) window.silenced++
    return stop.apply(this, args)
  }
  window.mechanisms = []
  window.breakers = []
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (this.buffer) {
      const duration = this.buffer.duration
      if (Math.abs(duration - 1.54) < 0.01 && this.playbackRate.value >= 0.975)
        window.samples.push(args[1])
      if (Math.abs(duration - 1.717) < 0.01) window.breakers.push(args[0])
      if (Math.abs(duration - 2.5) < 0.02) window.mechanisms.push(args[1])
      if (Math.abs(duration - 6.02) < 0.03) window.arrivals++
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

// Use Chromium's IME path, including native composition events. This tests
// game behavior around conversion, not a particular OS candidate dictionary.
async function ime(page) {
  const cdp = await page.context().newCDPSession(page)
  return {
    compose: (text) =>
      cdp.send('Input.imeSetComposition', {
        text,
        selectionStart: text.length,
        selectionEnd: text.length,
      }),
    commit: (text) => cdp.send('Input.insertText', { text }),
  }
}

async function chinese() {
  const initialCount = connections.length
  const p = await tab(game, { width: 1600, height: 900 })
  const choose = (value) => p.locator(value).click()
  const selected = async (id) =>
    assert.equal(await p.locator('[data-go=length][aria-pressed=true]').getAttribute('data-id'), id)
  await selected('odd')
  await choose('[data-go=language][data-lang=zh]')
  await selected('zh-odd')
  await choose('[data-go=length][data-id=zh-odd-short]')
  await choose('[data-go=theme][data-theme=sea]')
  await selected('zh-knocks')
  await choose('[data-go=language][data-lang=en]')
  await selected('knocks')
  await choose('[data-go=theme][data-theme=fun]')
  await selected('odd-short')
  await choose('[data-go=language][data-lang=zh]')
  await action(p, 'slower')
  await selected('zh-odd-short')
  assert.match(await p.locator('[data-go=skill]').innerText(), /20 字\/分/)
  await shot(p, 'zh-menu')
  await action(p, 'help')
  assert.match(await p.locator('#modal').innerText(), /选词上屏/)
  await escape(p)
  await pressEnter(p)
  const input = await ime(p)
  await p.waitForSelector('.dispatch.ready')
  const target = await prompt(p)
  await input.compose('zh')
  await input.commit(target.slice(0, 2))
  assert.equal(await count(p), 0)
  const line = await live(p)
  assert.match(line, /^[\u4e00-\u9fff]+$/u)
  assert.equal(line, target)
  assert.ok(line.length >= 28 && line.length < 51)
  assert.equal(await p.locator('#phrase').getAttribute('lang'), 'zh-CN')
  assert.ok((await p.locator('#phrase .han-stop').count()) > 0)
  await p.waitForSelector('#keys:focus', { state: 'attached' })
  await input.compose('pin')
  await input.compose('pinyin')
  assert.equal(await p.locator('#keys').inputValue(), 'pinyin')
  assert.equal(await count(p), 0)
  await checkPhrase(p)
  await shot(p, 'zh-preedit')
  await input.compose('')
  await p.keyboard.type('abc')
  await p.keyboard.insertText('。')
  await p.locator('#keys').evaluate(
    (el, text) => {
      for (const inputType of ['insertFromDrop', 'insertFromPaste', 'insertReplacementText']) {
        const init = { inputType, data: text, bubbles: true, cancelable: true }
        if (el.dispatchEvent(new InputEvent('beforeinput', init))) throw Error('allowed ' + inputType)
        el.dispatchEvent(new InputEvent('input', init))
      }
    },
    line.slice(0, 6),
  )
  assert.equal(await count(p), 0)
  assert.equal(await p.locator('#lamps .off').count(), 0)
  await input.compose('xuan')
  await input.commit(line.slice(0, 4))
  assert.equal(await count(p), 4)
  assert.equal(await p.locator('.current').textContent(), line[4])
  await checkPhrase(p)
  assert.equal(await p.locator('#keys').inputValue(), '')
  await shot(p, 'zh')
  await p.keyboard.insertText(line.slice(4, 7) + '錯誤候選')
  assert.equal(await count(p), 7)
  assert.equal(await p.locator('#lamps .off').count(), 1)
  assert.match(await p.locator('#guide').innerText(), /錯/)
  const firstRow = await checkPhrase(p, '錯')
  const across = firstRow.end + 2
  await p.keyboard.insertText(line.slice(7, 10) + '，' + line.slice(10, across))
  assert.equal(await count(p), across)
  const nextRow = await checkPhrase(p)
  assert.equal(nextRow.start, firstRow.end, 'one IME commit may carry across the margin')
  assert.equal(nextRow.copy, firstRow.preview)
  assert.equal(nextRow.baseline, firstRow.baseline)
  assert.equal(await p.locator('#lamps .off').count(), 0)
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [640, 360],
    [1600, 900],
  ]) {
    await resizeView(p, w, h)
    assert.equal(await p.locator('.focus-row .current').textContent(), line[across])
    await checkPhrase(p)
    assert.ok(
      await p.locator('#monitor').evaluate((el) => {
        const rect = el.getBoundingClientRect()
        return [...el.querySelectorAll('.type-row .char,.han-stop,#guide')].every((c) => {
          const box = c.getBoundingClientRect()
          return (
            box.left >= rect.left - 1 &&
            box.right <= rect.right + 1 &&
            box.top >= rect.top - 1 &&
            box.bottom <= rect.bottom + 1
          )
        })
      }),
      'Han characters fit the paper at ' + w,
    )
    if (w === 390) await shot(p, 'zh-portrait')
  }
  await escape(p)
  await p.waitForSelector('#modal')
  await escape(p)
  await p.waitForSelector('#keys:focus', { state: 'attached' })
  await action(p, 'settings')
  await p.selectOption('#scene', 'station')
  await escape(p)
  await p.waitForSelector('.chase #phrase')
  await p.waitForSelector('#keys:focus', { state: 'attached' })
  await input.compose('shi')
  await input.commit(line.slice(across, across + 4))
  assert.equal(await count(p), across + 4)
  await checkPhrase(p)
  await shot(p, 'zh-station')
  await action(p, 'settings')
  await p.selectOption('#scene', 'night')
  await escape(p)
  await p.waitForSelector('#keys:focus', { state: 'attached' })
  await p.keyboard.insertText(line.slice(across + 4))
  await p.waitForSelector('.result')
  assert.match(await p.locator('.endcopy .metrics').innerText(), /字\/分/)
  await action(p, 'exit')
  await p.waitForSelector('.night-menu')
  await selected('zh-odd-short')
  await action(p, 'packs')
  await action(p, 'editor')
  assert.equal(await p.locator('#pack-lang').inputValue(), 'zh')
  await p.fill('#title', '只差一个字')
  await p.fill('#sentences', '年年有余。\n年年有鱼呀。\n今年也有一条鱼。')
  await action(p, 'savepack')
  await p.waitForSelector('#modal', { state: 'detached' })
  await pressEnter(p)
  assert.equal(await live(p), '年年有余')
  await p.keyboard.insertText('年年有鱼')
  assert.equal(await count(p), 3)
  await checkPhrase(p, '鱼')
  assert.equal(await p.locator('#lamps .off').count(), 1)
  await p.keyboard.insertText('余')
  await p.waitForSelector('.pass')
  await p.close()
  assert.equal(connections.length, initialCount)
  console.log(
    'Chinese theme, IME cancel and commit, punctuation, prefix, pause, both desks, narrow layouts and workshop verified',
  )
}

async function chineseRoom() {
  const host = website ? { url: website, close: async () => {} } : await hostGame()
  try {
    const url = new URL(host.url)
    url.searchParams.set('pack', 'zh-odd-short')
    url.searchParams.set('pace', '72')
    const a = await tab(url.href)
    const strokes = []
    a.on('websocket', (socket) =>
      socket.on('framesent', ({ payload }) => {
        const msg = JSON.parse(payload)
        if (msg.t === 'type') strokes.push(msg.key)
      }),
    )
    await action(a, 'friends')
    await a.fill('#call', 'Moon')
    await action(a, 'create')
    const code = await a.locator('.code').innerText()
    assert.match(code, /^[A-Z0-9]{5}$/)
    const link = new URL(host.url)
    link.hash = 'room=' + code
    const b = await tab(link.href)
    await b.fill('#call', 'Sun')
    await action(b, 'join')
    await b.waitForSelector('.code')
    if (website && process.env.STORMWIRE_TEST_WIRE)
      assert.equal(connections.at(-1), process.env.STORMWIRE_TEST_WIRE)
    await a.waitForSelector('[data-go=start]:enabled')
    await action(a, 'start')
    const [line, other] = await Promise.all([live(a), live(b)])
    assert.equal(other, line)
    assert.match(line, /^[\u4e00-\u9fff]+$/u)
    const input = await ime(a)
    await input.compose('xuan')
    await input.compose('')
    await input.compose('ci')
    assert.equal(await count(a), 0)
    assert.deepEqual(strokes, [])
    await input.commit(line.slice(0, 4) + '錯不上传')
    await b.waitForFunction(() => document.querySelector('.dispatch')?.dataset.gap === '-4')
    assert.deepEqual(strokes, [line.slice(0, 4) + '錯'])
    await checkPhrase(a, '錯')
    await checkPhrase(b)
    assert.equal(await count(a), 4)
    assert.equal(await a.locator('#lamps .off').count(), 1)
    await b.keyboard.insertText(line.slice(0, 7))
    await a.waitForFunction(() => document.querySelector('.dispatch')?.dataset.gap === '-3')
    await shot(a, 'zh-room')
    for (let i = 4; i < line.length; i += 6) {
      await a.keyboard.insertText(line.slice(i, i + 6))
      await a.waitForTimeout(140)
    }
    await Promise.all([a.waitForSelector('.result'), b.waitForSelector('.result')])
    await Promise.all([action(a, 'scores'), action(b, 'scores')])
    assert.match(await a.locator('.row.self').innerText(), /冠军/)
    assert.match(await b.locator('.row:not(.self)').innerText(), /Moon.*冠军/s)
    await action(a, 'return')
    await b.waitForSelector('.code')
    await action(a, 'start')
    const [next, again] = await Promise.all([live(a), live(b)])
    assert.equal(next, again)
    assert.notEqual(next, line)
    assert.equal((await checkPhrase(a)).printed, '')
    assert.equal((await checkPhrase(b)).printed, '')
    await a.close()
    await b.waitForSelector('.result')
    await b.close()
    console.log(
      'Chinese PVP, candidate privacy, authoritative progress, two shared draws and disconnect verified',
    )
  } finally {
    await host.close()
  }
}

async function night() {
  const p = await tab(game, { width: 1600, height: 900 }, monitorInput)
  const measure = async (watch = false) =>
    p.evaluate((watch) => {
      const rect = (sel) => document.querySelector(sel).getBoundingClientRect()
      const inside = (a, b) =>
        a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1
      const view = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }
      const controls = [...document.querySelectorAll('header button,#monitor button')]
      const problems = controls
        .filter((el) => !inside(el.getBoundingClientRect(), view))
        .map((el) => el.dataset.go)
      if (!watch) {
        const image = document.querySelector('.descent img')
        if (image.naturalWidth !== 1672) problems.push('title')
        const title = rect('.descent img')
        const logo = rect('.descent h1')
        if (rect('.send').top < (logo.width > 1 ? logo.bottom : title.top + title.height * 0.47))
          problems.push('menu over title')
        return problems
      }
      const paper = rect('#monitor'),
        sheet = rect('#stock'),
        desk = rect('#desk')
      if (!inside(paper, view)) problems.push('offscreen')
      if (!inside(paper, sheet) || sheet.top < 0 || paper.height < 0.66 * paper.width)
        problems.push('stock')
      if (
        Math.abs(((paper.left - desk.left) / desk.width) * 1672 - 559) > 0.2 ||
        Math.abs(((paper.top - desk.top) / desk.height) * 941 - 104) > 0.2 ||
        Math.abs(((paper.bottom - desk.top) / desk.height) * 941 - 470) > 0.2
      )
        problems.push('registration')
      if (document.querySelector('#desk').naturalWidth !== 1672) problems.push('desk')
      if (document.querySelectorAll('.type-row').length !== 2) problems.push('rows')
      if (document.querySelectorAll('.next-copy').length !== 3) problems.push('read ahead')
      for (const el of document.querySelectorAll(
        '.paired-copy .char,.dispatch-line,.dispatch-foot,.dispatch #guide,#lamps',
      )) {
        if (!inside(el.getBoundingClientRect(), paper)) problems.push(el.className || el.id)
      }
      if (
        rect('.char.current').height < 20 ||
        getComputedStyle(document.querySelector('.char.current')).fontFamily.indexOf('Strike') < 0
      )
        problems.push('legibility')
      return [...new Set(problems)]
    }, watch)
  const frame = () =>
    p.evaluate(() =>
      ['#monitor', '#desk', '#ocean', '#typebars'].map((id) =>
        document.querySelector(id).getBoundingClientRect().toJSON(),
      ),
    )
  const sizes = [
    [320, 568],
    [390, 844],
    [640, 360],
    [768, 1024],
    [1024, 576],
    [1280, 720],
    [1920, 780],
    [1600, 900],
  ]
  await p.waitForSelector('body[data-scene="descent"] .night-menu')
  await shot(p, 'descent')
  for (const [width, height] of sizes) {
    await resizeView(p, width, height)
    assert.deepEqual(await measure(), [], width + ' × ' + height + ' menu')
  }
  await p.locator('[data-go=theme][data-theme=sea]').click()
  await p.locator('[data-go=length][data-id=knocks]').click()
  await action(p, 'faster')
  assert.match(await p.locator('[data-go=skill]').innerText(), /72 WPM/)
  await action(p, 'slower')
  await action(p, 'slower')
  assert.match(await p.locator('[data-go=skill]').innerText(), /20 WPM/)
  await p.reload()
  await p.waitForSelector('[data-id=knocks][aria-pressed=true]')
  await pressEnter(p)
  await p.waitForSelector('body[data-scene="watch"] .dispatch.ready')
  await p.waitForSelector('#ocean[data-bells="7"]')
  await p.keyboard.type('zz')
  assert.equal(await count(p), 0)
  const line = await live(p)
  assert.equal(line.length, 239)
  await p.evaluate(() => document.fonts.ready)
  const initial = await frame()
  for (const [x, y] of [
    [0, 0],
    [1570, 830],
    [470, 145],
  ])
    await p.mouse.move(x, y)
  assert.deepEqual(await frame(), initial, 'pointer moved the desk')
  const movement = await p.evaluate(() => {
    const canvas = document.querySelector('#typebars')
    // Accumulate the visible poses on the GPU. Reading pixels in each frame
    // forces a synchronous flush that can outlast the entire 125 ms stroke.
    const trace = document.createElement('canvas')
    trace.width = canvas.width
    trace.height = canvas.height
    const path = trace.getContext('2d')
    const ink = (c, x, y, w, h) => c.getImageData(x, y, w, h).data.some((v, i) => i % 4 === 3 && v > 30)
    return new Promise((resolve) => {
      const start = performance.now()
      dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }))
      function sample(now) {
        path.drawImage(canvas, 0, 0)
        if (now - start < 280) requestAnimationFrame(sample)
        else
          resolve({
            keys: ink(path, 136, 256, 75, 65),
            arms: ink(path, 410, 25, 160, 137),
            cleared: !ink(canvas.getContext('2d'), 100, 0, 600, 500),
          })
      }
      requestAnimationFrame(sample)
    })
  })
  assert.deepEqual(movement, { keys: true, arms: true, cleared: true })
  assert.equal(await count(p), 1)
  await p.keyboard.type(line.slice(1, 2))
  assert.equal(await p.locator('.current.gap').count(), 1)
  await checkPhrase(p)
  await p.keyboard.type(wrong(line[2]))
  await checkPhrase(p, wrong(line[2]))
  await p.waitForSelector('.dispatch.miss', { state: 'detached' })
  await checkPhrase(p, wrong(line[2]))
  assert.equal(await count(p), 2)
  assert.equal(await p.locator('#lamps .off').count(), 1)
  const margin = Number(await p.locator('#phrase').getAttribute('data-end'))
  await p.keyboard.type(line.slice(2, margin - 1), { delay: 20 })
  const before = await checkPhrase(p)
  assert.equal(before.active, ' ')
  assert.ok(before.preview.length > 0)
  await p.keyboard.press('Space')
  const rolled = await checkPhrase(p)
  assert.equal(rolled.start, margin)
  assert.equal(rolled.printed, '')
  assert.equal(rolled.copy, before.preview)
  assert.equal(rolled.baseline, before.baseline)
  assert.equal(rolled.upcoming, 3)
  assert.ok(rolled.copy.length + rolled.ahead.length >= 84)
  await p.keyboard.type(line.slice(margin, 44), { delay: 20 })
  assert.equal(await count(p), 44)
  assert.equal(await p.locator('#lamps .off').count(), 0)
  await shot(p, 'night')
  for (const [width, height] of sizes) {
    await resizeView(p, width, height)
    assert.deepEqual(await measure(true), [], width + ' × ' + height + ' dispatch')
    assert.equal(await p.locator('.focus-row .current').textContent(), line[44])
    await checkPhrase(p)
    if (width === 390) await shot(p, 'night-portrait')
  }
  await p.locator('#myrank').click()
  assert.equal(await p.locator('.radio-seats>div').count(), 8)
  await p.locator('#myrank').click()
  await escape(p)
  const frozen = await p.locator('#content').innerText()
  await p.waitForTimeout(340)
  assert.equal(await p.locator('#content').innerText(), frozen)
  await escape(p)
  await action(p, 'settings')
  await p.selectOption('#scene', 'station')
  await p.waitForSelector('.chase .current')
  assert.equal(await count(p), 44)
  await p.selectOption('#scene', 'night')
  await p.waitForSelector('.dispatch .current')
  await p.check('#reduced')
  await escape(p)
  assert.deepEqual(await frame(), initial)
  const strokes = () => p.locator('#typebars').evaluate((c) => c.toDataURL())
  const still = await strokes()
  await p.keyboard.type(line.slice(44, 49))
  assert.equal(await count(p), 49)
  assert.equal(await strokes(), still, 'reduced motion moved the keybed')
  await p.keyboard.type(line.slice(49), { delay: 14 })
  await p.waitForSelector('#vista[data-surface]')
  await p.waitForSelector('.result')
  await shot(p, 'night-surface')
  assert.match(await p.locator('.endcopy .metrics').innerText(), /99\.6%/)
  assert.match(await p.locator('.endcopy h2').innerText(), /救援船/)
  await action(p, 'scores')
  assert.equal(await p.locator('#ranking .row').count(), 8)
  assert.match(await p.locator('#ranking .row.self').innerText(), /冠军/)
  await action(p, 'exit')
  await p.waitForSelector('.night-menu')
  await action(p, 'packs')
  await p.locator('[data-go=choose][data-id=north-coast]').click()
  await pressEnter(p)
  const short = await live(p)
  assert.ok(short.length < 90)
  await p.keyboard.press('Space')
  await checkPhrase(p, ' ')
  assert.equal(await p.locator('.imprint .mistake.gap').count(), 1)
  await p.keyboard.type(short, { delay: 20 })
  await p.waitForSelector('.pass')
  await escape(p)
  await p.locator('#modal [data-go=exit]').click()
  await p.waitForSelector('body[data-scene="descent"]')
  await p.close()
  console.log(
    'Night desk optics, typing action, faults, scene swap, accessibility, finish and workshop verified',
  )
}

async function chase() {
  const initialCount = connections.length
  const p = await tab(game, { width: 1440, height: 810 }, monitorInput, true)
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
  await checkPhrase(p)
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
    await checkPhrase(p)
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
    await p.waitForFunction(
      (count) => Number(document.querySelector('#ocean').dataset.bells) === count,
      7 - 2 * n,
    )
    await expectTrack(p)
    if (n === 3) {
      await p.waitForSelector('#vista.duel')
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
  await p.waitForSelector('#vista[data-outcome=rise] #ocean[data-bells="0"]')
  await shot(p, 'chase-finish')
  await p.waitForSelector('#vista[data-surface]', { timeout: 6500 })
  assert.match(await p.locator('.endcopy h2').innerText(), /救援船/)
  await shot(p, 'rescue')
  const measured = await p.evaluate(() => ({
    arrivals: window.arrivals,
    mechanics: window.mechanisms,
    count: window.samples.length,
    loops: window.clips.length,
    dropouts: window.breakers,
    keys: window.keys.sort((a, b) => a - b),
  }))
  assert.equal(measured.dropouts.length, 7)
  assert.equal(measured.arrivals, 1)
  assert.equal(measured.loops, 3)
  assert.equal(measured.mechanics.filter((t) => t === 0.9).length, 4)
  assert.ok(measured.mechanics.filter((t) => t === 0).length > 3)
  assert.ok(measured.count >= text.length)
  assert.equal(await p.locator('.standings .row').count(), 8)
  assert.equal(connections.length, initialCount)
  await pressEnter(p)
  await p.waitForSelector('#vista:not([data-surface]) #ocean[data-bells="7"]')
  assert.equal(await p.evaluate(() => window.silenced), 1, 'restarting kept the rescue sounds')
  await p.waitForSelector('.chase')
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
      JSON.stringify({ night: false, skill: 2, selected: 'north-coast', edition: 2, quality: 0.65 }),
    )
  })
  assert.match(await p.locator('.dial-label').innerText(), /112 WPM/)
  assert.match(await p.locator('[data-go=packs]').innerText(), /沉井日志/)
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
        night: false,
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
  const page = await tab(game, { width: 1440, height: 810 }, monitorInput, true)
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
  assert.match(await page.locator('.endcopy h2').innerText(), /正在上浮|救援船/)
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
  assert.equal(sound.clips.length, 3, 'ambience, menu and race scores loop independently')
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
  const page = await tab(game, undefined, undefined, true)
  const defaultPack = await page.locator('[data-go=packs]').innerText()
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
  assert.equal(await page.locator('[data-go="packs"]').innerText(), defaultPack)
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
    await a.locator('[data-go=choose][data-id=ballast]').click()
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
    const copyColor = await a
      .locator('[data-go="invite"]')
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    assert.equal(copyColor, 'rgba(0, 0, 0, 0)', 'invitation text should stay on the paper on hover')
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
    const paper = await a.locator('#monitor').boundingBox()
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [640, 360],
      [1024, 576],
    ]) {
      await resizeView(a, width, height)
      assert.ok(
        await a.evaluate(() => {
          const paper = document.querySelector('#monitor').getBoundingClientRect()
          return [...document.querySelectorAll('.lobby button,.lobby .seat,.lobby .code')].every(
            (el) => {
              const r = el.getBoundingClientRect()
              return (
                r.x >= paper.left - 1 &&
                r.right <= paper.right + 1 &&
                r.top >= paper.top - 1 &&
                r.bottom <= paper.bottom + 1
              )
            },
          )
        }),
        'printed lobby fits at ' + width,
      )
      if (width === 320) await shot(a, 'room-small')
    }
    await action(a, 'start')
    const [lineA, lineB] = await Promise.all([live(a), live(b)])
    assert.deepEqual(await a.locator('#monitor').boundingBox(), paper, 'starting a room moved the paper')
    assert.equal(lineA, lineB)
    await b.keyboard.type(lineA.slice(0, 4))
    await a.waitForFunction(() => document.querySelector('.dispatch')?.dataset.gap === '-4')
    await a.locator('#myrank').click()
    assert.equal(await a.locator('.radio-seats .tracked b').innerText(), '+4')
    await a.locator('#myrank').click()
    assert.ok(lineA.length >= 929 && lineA.length <= 995)
    await a.keyboard.type(lineA, { delay: 32 })
    await Promise.all([a.waitForSelector('.result'), b.waitForSelector('.result')])
    await Promise.all([action(a, 'scores'), action(b, 'scores')])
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
  const page = await tab(game, { width: 1080, height: 680 }, undefined, true)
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
      const active = document.querySelector('.dispatch')
      if (!active) return
      return {
        pos: parseInt(active.querySelector('#typed').textContent),
        rank: Number(active.dataset.position),
        delta: -Number(active.dataset.gap),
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

// The paper is DOM, the carriage is a baked moving part, and the window
// contains independently simulated bells. Their frames must share a fixed lens.
async function fixedView(p) {
  const geometry = () =>
    p.evaluate(() =>
      ['#monitor', '#cabin', '#meters', '#plungers', '#shaft', '#ocean', '#rig'].map((selector) => {
        const node = document.querySelector(selector)
        const r = node.getBoundingClientRect()
        return [r.x, r.y, r.width, r.height, getComputedStyle(node).transform]
      }),
    )
  const before = await geometry()
  const { width, height } = p.viewportSize()
  const move = async () => {
    for (const [x, y] of [
      [1, 1],
      [width - 2, height - 2],
      [1, height - 2],
      [width - 2, 1],
    ]) {
      await p.mouse.move(x, y)
      await p.waitForTimeout(116)
      assert.deepEqual(await geometry(), before, 'pointer changed the optical frame')
    }
  }
  await move()
  return async () => {
    await p.waitForTimeout(450)
    assert.deepEqual(await geometry(), before, 'starting a race moved the paper or camera')
    await move()
  }
}

// The pose used for the lamp and the tracked rival printed on the slip
// share a berth. Renderers sample the model at different frame rates.
async function expectTrack(p) {
  await p.waitForFunction(
    () => {
      const target = document.querySelector('.station.tracked:not(.out)')
      const ocean = document.querySelector('#ocean')
      const berth = target?.dataset.berth
      return Number(berth) >= 0 && ocean?.dataset.track === berth
    },
    null,
    { timeout: 4000 },
  )
}

// Preserve actual keyboard position through the desktop/portrait breakpoints.
async function porthole() {
  const link = new URL(game)
  link.searchParams.set('pack', 'ballast')
  link.searchParams.set('pace', '20')
  const p = await tab(link.href, { width: 1366, height: 768 }, () => {
    localStorage.setItem('stormwire:v1', JSON.stringify({ night: false, quality: 0.65, muted: true }))
    window.rings = 0
    const draw = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      if (this.canvas.id === 'meters' && args.length === 8 && args[5] < -120) window.rings++
      return draw.call(this, image, ...args)
    }
  })
  const sizes = [
    [320, 640],
    [768, 1024],
    [704, 570],
    [705, 570],
    [820, 800],
    [819, 800],
    [1920, 820],
    [1366, 768],
  ]
  async function resize(width, height) {
    await p.setViewportSize({ width, height })
    await p.evaluate(
      () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    const issues = await p.evaluate(() => {
      const bad = []
      const paper = document.querySelector('#monitor').getBoundingClientRect()
      for (const node of document.querySelectorAll(
        '#monitor button,#phrase,.focus-row .current,#typed',
      )) {
        const r = node.getBoundingClientRect()
        if (!r.width || !r.height) continue
        if (
          r.left < Math.max(0, paper.left) - 1 ||
          r.top < Math.max(0, paper.top) - 1 ||
          r.right > Math.min(innerWidth, paper.right) + 1 ||
          r.bottom > Math.min(innerHeight, paper.bottom) + 1
        )
          bad.push(node.id || node.textContent.slice(0, 18))
        if (
          node.matches('button:not(:disabled)') &&
          !node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        )
          bad.push('covered ' + node.textContent)
      }
      return bad
    })
    assert.deepEqual(issues, [], width + 'x' + height + ' paper or control overflow')
  }
  for (const size of sizes) await resize(...size)
  await action(p, 'settings')
  await escape(p)
  await pressEnter(p)
  const line = await live(p)
  let pos = 0
  for (const size of sizes) {
    await resize(...size)
    const caret = p.locator('.focus-row .char.current')
    assert.equal(await caret.textContent(), line[pos])
    const input = line.slice(pos, pos + 13)
    await checkPhrase(p)
    await p.keyboard.type(input)
    pos += input.length
    assert.equal(await count(p), pos)
    assert.equal(await caret.textContent(), line[pos])
  }
  // Force a complete normal-width line so a resize alone cannot satisfy this check.
  const n = await p.evaluate(() => window.rings)
  await p.keyboard.type(line.slice(pos, pos + 40), { delay: 19 })
  await p.waitForFunction((n) => window.rings > n, n, { timeout: 3000 })
  assert.equal(await count(p), pos + 40)
  await shot(p, 'porthole')
  await p.close()
  console.log(
    'Keyboard across eight viewport sizes, paper, controls and animated end-of-line bell verified',
  )
}

async function station() {
  const link = new URL(game)
  link.searchParams.set('pack', 'ballast')
  link.searchParams.set('pace', '105')
  const page = await tab(link.href, { width: 1440, height: 810 }, () => {
    localStorage.setItem(
      'stormwire:v1',
      JSON.stringify({ night: false, quality: 0.65, reduced: false, muted: true }),
    )
  })
  assert.match(await page.locator('.subtitle').innerText(), /963 字/)
  assert.match(await page.locator('h1').innerText(), /沉井八号/)
  await page.waitForSelector('#ocean[data-bells="7"]')
  const onCourse = await fixedView(page)
  const frame = () => page.evaluate(() => document.querySelector('#bubbles').toDataURL())
  const glass = await frame()
  await page.waitForTimeout(330)
  assert.ok((await frame()) !== glass, 'no visible motion on the observation port')
  await pressEnter(page)
  await onCourse()
  const line = await live(page)
  assert.ok(line.length >= 929 && line.length <= 995)
  const bed = () => page.evaluate(() => document.querySelector('#plungers').toDataURL())
  const carriage = await bed()
  await page.keyboard.type(line.slice(0, 11), { delay: 55 })
  await page.waitForTimeout(300)
  assert.equal(await count(page), 11)
  await expectTrack(page)
  assert.ok((await bed()) !== carriage, 'carriage failed to follow the line')
  await escape(page)
  await page.waitForTimeout(160)
  const stopped = await frame()
  await page.waitForTimeout(360)
  assert.ok((await frame()) === stopped, 'the ocean moved while solo was paused')
  await page.locator('#modal [data-go=exit]').click()
  await action(page, 'settings')
  await page.locator('#reduced').check()
  await escape(page)
  await page.waitForTimeout(175)
  const calm = await frame()
  await page.waitForTimeout(370)
  assert.ok((await frame()) === calm, 'reduced motion did not freeze the glass')
  await page.close()
  console.log(
    'Locked view, submerged background, long dispatch, carriage, pause and reduced motion verified',
  )
}

async function gpu() {
  const page = await tab(game, { width: 840, height: 500 }, () => {
    localStorage.setItem('stormwire:v1', JSON.stringify({ night: false, quality: 2, reduced: true }))
  })
  await page.waitForSelector('body.online-gpu')
  await page.waitForTimeout(450)
  const geometry = await page.locator('#rig').evaluate((canvas) => {
    const { width, height } = canvas.getBoundingClientRect()
    const port = document.querySelector('#ocean').getBoundingClientRect()
    return {
      gl: !!canvas.getContext('webgl2'),
      fillsWindow: width === port.width && height === port.height,
      fits: canvas.width >= width * 0.8 && canvas.height >= height * 0.8 && width > 600 && height > 100,
    }
  })
  assert.deepEqual(geometry, { gl: true, fillsWindow: true, fits: true })
  await shot(page, 'webgl')
  const onCourse = await fixedView(page)
  await pressEnter(page)
  await onCourse()
  const line = await live(page)
  await page.keyboard.type(line.slice(0, 12))
  assert.equal(await count(page), 12)
  assert.equal(await page.locator('.current').textContent(), line[12])
  await shot(page, 'webgl-race')
  const simulateLoss = await page.evaluate(() => {
    const canvas = document.querySelector('#rig')
    const ext = canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
    if (!ext) return false
    window.restoreTestContext = () => ext.restoreContext()
    ext.loseContext()
    return true
  })
  if (simulateLoss) {
    await page.waitForSelector('body:not(.online-gpu)')
    await page.keyboard.type(line.slice(12, 18))
    assert.equal(await count(page), 18)
    await page.waitForTimeout(360)
    await page.evaluate(() => window.restoreTestContext())
    await page.waitForSelector('body.online-gpu')
    await page.keyboard.type(line.slice(18, 24))
    assert.equal(await count(page), 24)
    await shot(page, 'webgl-restored')
    console.log('Kept typing through a WebGL context loss and recovery')
  }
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
  chinese,
  chineseRoom,
  night,
  station,
  porthole,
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
