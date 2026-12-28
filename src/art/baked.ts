import plate from '../../assets/receiver.webp'

/** Fixed-camera version of the actual receiver, rendered by tools/bake.mjs.
 * Calculate the perspective position of every moving key on the same plane.
 * This keeps visual feedback even on machines where WebGL uses the CPU.
 */
export function bakedRadio(root: HTMLElement) {
  root.style.backgroundImage = 'url("' + plate + '")'
  const needle = document.createElement('div')
  needle.className = 'dial-pointer'
  root.append(needle)
  const leds = Array.from({ length: 3 }, (_, i) => {
    const el = document.createElement('i')
    el.className = 'signal-led'
    el.style.left = 1200 + (231 + 23 * i) * 0.9965 + 'px'
    root.append(el)
    return el
  })
  const keys = new Map<string, HTMLElement>()
  const rows: [[string, number], ...Array<[string, number]>] = [
    ['1234567890-=', 0],
    ['qwertyuiop', 1.5],
    ['asdfghjkl', 1.7],
    ['zxcvbnm', 2.25],
    [' ', 2.8],
  ]
  for (const [index, [letters, start]] of rows.entries()) {
    const y = (2 - index) * 41
    const d = 1.239
    const depth = 200 - Math.sin(d) * y + Math.cos(d) * 33
    const scale = 1140 / (1140 - depth)
    const center = 510 + (318 - Math.cos(d) * y - Math.sin(d) * 33) * scale
    for (const [n, ch] of Array.from(letters).entries()) {
      const width = ch === ' ' ? 7.4 : 1
      const x = 1200 + (-399 + (start + n + width / 2) * 57) * scale
      const el = document.createElement('div')
      el.className = 'press-light'
      el.style.cssText =
        'left:' +
        x +
        'px;top:' +
        center +
        'px;width:' +
        (width * 57 - 8) * scale +
        'px;height:' +
        25 * scale +
        'px;transform:translate(-50%,-50%) skewX(' +
        (x - 1200) * 0.048 +
        'deg)'
      root.append(el)
      keys.set(ch, el)
    }
  }
  let lastError = -1
  let lastPress = -500
  return {
    resize(k: number, tilt: number) {
      root.style.transform = 'translate(-50%,-50%) scale(' + k + ') translateY(' + tilt + 'px)'
    },
    press(key: string, bad: boolean, reduce: boolean) {
      const el = keys.get(key)
      if (el) {
        el.style.background = bad ? '#ff4728' : '#ffb04c'
        el.style.color = bad ? '#ff4728' : '#ffae47'
        el.getAnimations().forEach((a) => a.cancel())
        el.animate([{ opacity: 0.74 }, { opacity: 0 }], { duration: 140, easing: 'ease-out' })
      }
      if (!reduce) {
        const gap = performance.now() - lastPress
        const angle = Math.min(32, 4 + Math.max(0, 360 - gap) * 0.074)
        lastPress = performance.now()
        needle.getAnimations().forEach((a) => a.cancel())
        needle.animate([{ rotate: angle + 'deg' }, { rotate: '-23deg' }], {
          duration: 670,
          easing: 'ease-out',
        })
      }
    },
    signal(errors: number) {
      if (errors === lastError) return
      lastError = errors
      leds.forEach((el, i) => el.classList.toggle('red-led', i >= 3 - errors))
    },
  }
}
