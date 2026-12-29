import { mount, unmount } from 'svelte'
import './modals.css'
import './compact.css'
import './chase.css'
import './night.css'
import './chinese.css'
import './copy.css'
import App from './App.svelte'
const app = mount(App, { target: document.getElementById('app')! })
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    void unmount(app)
  })
export default app
