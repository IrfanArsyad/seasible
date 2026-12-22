import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'
import { i18n } from './lib/i18n/index.svelte'
import { theme } from './lib/stores/theme.svelte'
import { installErrorLogging } from './lib/utils/error-log'

// Pasang tema sebelum render pertama supaya tidak berkedip.
theme.init()
i18n.init()
installErrorLogging()

const app = mount(App, {
  target: document.getElementById('app')!
})

// Hanya untuk pengujian UI otomatis (build dengan VITE_E2E=1). Tidak ada di build rilis.
if (import.meta.env.VITE_E2E) {
  void import('./lib/stores/database.svelte').then(({ database }) => {
    Object.assign(window, { __seasible: { database } })
  })
}

export default app
