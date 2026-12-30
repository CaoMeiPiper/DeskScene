import { createApp, watch } from 'vue'
import './style.css'
import App from './App.vue'
import Surface from './Surface.vue'
import './finish.css'
import { surface } from './bridge'
import { problem, prefs } from './studio'
const preferred = window.matchMedia('(prefers-color-scheme: dark)')
function appearance() {
  const pick = surface ? 'system' : prefs.value.appearance
  document.documentElement.dataset.appearance =
    pick === 'system' ? (preferred.matches ? 'dark' : 'light') : pick
}
preferred.addEventListener('change', appearance)
watch(() => prefs.value.appearance, appearance, { immediate: true })
const app = createApp(surface ? Surface : App)
app.config.errorHandler = (e) => {
  console.error(e)
  problem(e)
}
window.addEventListener('unhandledrejection', (e) => {
  problem(e.reason)
})
app.mount('#app')
if (import.meta.env.VITE_SMOKE === 'yes') void import('../tests/native.smoke').then((m) => m.run())
