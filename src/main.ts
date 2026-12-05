import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './style.css'

const app = createApp(App)
app.use(createPinia()) // 在挂载前注册，所有组件才能用useXxxStore
app.use(router) // 路由要在moutn之前注册，否则RouterView拿不到实例
app.mount('#app')
