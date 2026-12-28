import { letter } from '../core/pack.ts'
import type { UserAction } from './ui.ts'

export type KeyboardContext = {
  modal: boolean
  active: boolean
  online: boolean
  enter?: UserAction
}
export function keyboard(
  input: HTMLInputElement,
  context: () => KeyboardContext,
  go: (action: UserAction) => void,
  strike: (key: string) => void,
  notice: (message: string) => void,
) {
  const cleanup = new AbortController()
  const options = { signal: cleanup.signal }
  let lastHint = -3000
  const hint = () => {
    const now = performance.now()
    if (now - lastHint > 2000 && context().active && !context().modal) {
      notice('请切换到英文键盘 · A–Z 和空格')
      lastHint = now
    }
  }
  window.addEventListener(
    'keydown',
    (e) => {
      const c = context()
      if (c.modal || e.metaKey || e.altKey || e.ctrlKey || document.hidden) return
      if (e.isComposing || e.keyCode === 229 || e.key === 'Process' || e.key === 'Dead') {
        hint()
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
  // Some soft keyboards emit insertText with no physical keydown. Ignore bulk
  // edits, auto-replacements, composition output, drops and clipboard input.
  input.addEventListener('paste', (e) => e.preventDefault(), options)
  input.addEventListener('drop', (e) => e.preventDefault(), options)
  input.addEventListener(
    'input',
    (e) => {
      const ev = e as InputEvent
      if (ev.isComposing) {
        hint()
        return
      }
      input.value = ''
      const c = context()
      if (c.modal || !c.active || document.hidden) return
      if (ev.inputType === 'insertText' && ev.data && letter(ev.data)) strike(ev.data)
      else hint()
    },
    options,
  )
  input.addEventListener(
    'compositionend',
    () => {
      input.value = ''
      hint()
    },
    options,
  )
  return () => cleanup.abort()
}
