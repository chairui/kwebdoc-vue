// demo-vue 入口：只负责读取运行时配置 + 挂载演示站
import { createApp } from 'vue'
import './global.css'
import '@kwebdoc/vue/style.css'
import './landing.css'
import App from './App.vue'

// 演示站仍在运行时读取 config.json（库本身不发 fetch）
async function bootstrap() {
  let config = null
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}config.json`, { cache: 'no-cache' })
    if (res.ok) config = await res.json()
  } catch (e) { /* 配置缺失时保持默认 */ }

  createApp(App, { config }).mount('#app')
}

bootstrap()
