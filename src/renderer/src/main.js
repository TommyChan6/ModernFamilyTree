import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { initObservability } from './lib/observability.js'
import { installRipple } from './lib/ripple.js'
import { vClickable, vTablist } from './lib/a11y'
import './styles/global.css'
import './styles/iconStyles.css'
import './styles/ink.css'
import './styles/medieval.css'

const app = createApp(App)
app.use(createPinia())
// Accessibility directives (lib/a11y.ts): keyboard-operable click targets and
// arrow-key tablists, available in every template.
app.directive('clickable', vClickable)
app.directive('tablist', vTablist)
initObservability(app)
app.mount('#app')
installRipple()
