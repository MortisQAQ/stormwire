import type { ClientMod } from './api.ts'
import './amber.css'

/** Example visual mod. Remove everything we attached when the player disables it. */
export default {
  id: 'amber',
  name: '琥珀色显像管',
  enabledByDefault: false,
  activate({ screen }) {
    screen.classList.add('amber')
    return { dispose: () => screen.classList.remove('amber') }
  },
} satisfies ClientMod
