import type { ClientMod } from './api.ts'

/** Example HUD mod. No match, network or storage references are needed. */
export default {
  id: 'streak',
  name: '连击计数',
  enabledByDefault: true,
  activate({ hint }) {
    let hits = 0
    return {
      onEvent(event) {
        if (event.type === 'key') {
          hits = event.wrong ? 0 : hits + event.key.length
          hint(hits >= 5 ? '连续正确 × ' + hits : '')
        } else if (event.type === 'start' || event.type === 'reset' || event.type === 'count') {
          hits = 0
          hint('')
        }
      },
    }
  },
} satisfies ClientMod
