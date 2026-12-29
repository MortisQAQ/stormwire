import { committed, letter, maxCommit, type Language } from '../core/language.ts'
import type { UserAction } from './ui.ts'

export type KeyboardContext = {
  modal: boolean
  active: boolean
  online: boolean
  lang?: Language
  live?: boolean
  enter?: UserAction
}
export function keyboard(
  input: HTMLInputElement,
  context: () => KeyboardContext,
  go: (action: UserAction) => void,
  strike: (key: string) => void,
  notice: (message: string) => void,
  clack: (key: string) => void,
) {
  const cleanup = new AbortController()
  const options = { signal: cleanup.signal }
  let lastHint = -3000
  const hint = () => {
    const now = performance.now()
    if (now - lastHint > 2000 && context().active && !context().modal) {
      notice(
        context().lang === 'zh' ? '请切换到中文输入法，选词后上屏' : '请切换到英文键盘 · A–Z 和空格',
      )
      lastHint = now
    }
  }
  const chinese = () => {
    const c = context()
    return c.lang === 'zh' && c.live && !c.modal && !document.hidden
  }
  let composing = false
  let accept = false
  let followUp = ''
  let clearFollowUp = 0
  function reset() {
    composing = accept = false
    followUp = ''
    delete input.dataset.composing
    input.value = ''
  }
  function confirm(data: string) {
    if (!chinese() || !data) return
    const value = committed(data, 'zh')
    if (value) strike(value)
    else if (data.length > maxCommit) notice('请分段选词，每次最多 ' + maxCommit + ' 字')
    else if (/[a-z]/i.test(data)) hint()
  }
  // Leave candidate navigation to the OS. Only committed text can reach
  // the session. Partial pinyin never becomes a network message.
  input.addEventListener(
    'compositionstart',
    () => {
      composing = true
      accept = !!chinese()
      followUp = ''
      if (accept) input.dataset.composing = ''
    },
    options,
  )
  input.addEventListener(
    'compositionend',
    (e) => {
      const valid = composing && accept
      reset()
      if (context().lang !== 'zh') {
        hint()
        return
      }
      // Some IMEs emit a final insertText after compositionend. One turn
      // only, so two separately selected identical words both count.
      followUp = e.data
      clearTimeout(clearFollowUp)
      clearFollowUp = window.setTimeout(() => (followUp = ''), 0)
      if (valid) confirm(e.data)
    },
    options,
  )
  input.addEventListener('blur', reset, options)
  window.addEventListener(
    'blur',
    () => {
      accept = false
    },
    options,
  )
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.target instanceof Element && e.target.closest('button,dialog')) accept = false
    },
    { ...options, capture: true },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      const c = context()
      if (c.modal || e.metaKey || e.altKey || e.ctrlKey || document.hidden) return
      followUp = ''
      const zh = c.lang === 'zh'
      if (zh && c.live && !e.repeat && !(e.target instanceof HTMLButtonElement)) {
        if (/^Key[A-Z]$/.test(e.code)) clack(e.code[3].toLowerCase())
        else if (e.code === 'Space') clack(' ')
      }
      if (composing || e.isComposing || e.keyCode === 229 || e.key === 'Process' || e.key === 'Dead') {
        if (!zh) hint()
        return
      }
      if (e.key === 'Escape' && c.active) {
        e.preventDefault()
        if (!e.repeat) go(c.online ? 'leave' : 'pause')
        return
      }
      if (e.key === 'Enter' && c.enter && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        if (!e.repeat) go(c.enter)
        return
      }
      if (!c.active) return
      if (zh) {
        if (
          c.live &&
          document.activeElement !== input &&
          !(e.target instanceof HTMLButtonElement) &&
          letter(e.key)
        )
          input.focus({ preventScroll: true })
        return
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault()
        return
      }
      if (letter(e.key)) {
        if (e.key === ' ' && e.target instanceof HTMLButtonElement) return
        e.preventDefault()
        if (!e.repeat) strike(e.key)
      } else if (e.key.length === 1) hint()
    },
    options,
  )
  // Some soft keyboards emit insertText with no physical keydown.
  input.addEventListener('paste', (e) => e.preventDefault(), options)
  input.addEventListener('drop', (e) => e.preventDefault(), options)
  input.addEventListener(
    'beforeinput',
    (e) => {
      if (
        e.inputType === 'insertFromPaste' ||
        e.inputType === 'insertFromDrop' ||
        e.inputType === 'insertReplacementText'
      )
        e.preventDefault()
    },
    options,
  )
  input.addEventListener(
    'input',
    (e) => {
      const ev = e as InputEvent
      const c = context()
      if (ev.isComposing || composing) {
        if (c.lang !== 'zh') hint()
        return
      }
      input.value = ''
      if (c.modal || !c.active || document.hidden) return
      if (c.lang === 'zh') {
        if (
          ev.data &&
          ev.data !== followUp &&
          (ev.inputType === 'insertText' || ev.inputType === 'insertFromComposition')
        )
          confirm(ev.data)
        followUp = ''
        return
      }
      if (ev.inputType === 'insertText' && ev.data && letter(ev.data)) strike(ev.data)
      else hint()
    },
    options,
  )
  return () => {
    cleanup.abort()
    clearTimeout(clearFollowUp)
  }
}
