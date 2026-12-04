// demo-vue 入口：只负责读取运行时配置 + 挂载演示站
import { createApp } from 'vue'
import './global.css'
import '@kwebdoc/vue/style.css'
import './landing.css'
import App from './App.vue'
import { preloadSample } from './sample-doc.ts'

// 演示站仍在运行时读取 config.json（库本身不发 fetch）
async function bootstrap() {
  let config = null
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}config.json`, { cache: 'no-cache' })
    if (res.ok) config = await res.json()
  } catch (e) { /* 配置缺失时保持默认 */ }

  createApp(App, { config }).mount('#app')

  // 首屏挂载完成后再后台预取示例文档到内存：用户浏览宣传页时就把 1.3MB 文件读好，
  // 点击「打开示例 / 只读查看」时不再发起大文件请求（CDN 响应体可能挂起）。
  // 延后到挂载后也避免与 JS/CSS/config.json 并发争抢连接。
  preloadSample()
}

bootstrap()
