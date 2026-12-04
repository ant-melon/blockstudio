import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import './style.css'

const app = createApp(App)
app.use(createPinia()) // 在挂载前注册，所有组件才能用useXxxStore
app.mount('#app')
