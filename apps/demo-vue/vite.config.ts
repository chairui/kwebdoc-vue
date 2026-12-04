import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const readPkg = (url: URL) => JSON.parse(readFileSync(fileURLToPath(url), 'utf8'))
const demoPkg = readPkg(new URL('./package.json', import.meta.url))
const corePkg = readPkg(new URL('../../../kwebdoc-core/package.json', import.meta.url))

// dev / preview 启动时在终端输出程序标识信息
function startupBanner() {
  const lines = [
    `${demoPkg.name}  v${demoPkg.version}`,
    `License  ${demoPkg.license}`,
    `Author   ${demoPkg.author.name} <${demoPkg.author.email}>`,
    `Engine   @kwebdoc/core v${corePkg.version}`,
  ]
  const width = Math.max(...lines.map((s) => s.length)) + 4
  const rule = '─'.repeat(width)
  const text = `\n┌${rule}┐\n${lines.map((s) => `│  ${s.padEnd(width - 4)}  │`).join('\n')}\n└${rule}┘\n`
  return {
    name: 'kwebdoc-startup-banner',
    configureServer(server: { config: { logger: { info: (msg: string) => void } } }) {
      server.config.logger.info(text)
    },
    configurePreviewServer(server: { config: { logger: { info: (msg: string) => void } } }) {
      server.config.logger.info(text)
    },
  }
}

// demo-vue 演示站。core 通过 npm link / file: 从相邻仓库解析（见 packages/vue/package.json）。
// build 用相对 base（'./'），产物可直接部署到任意子路径（如 GitHub Pages 的 /kwebdoc-vue/）；
// dev 仍需根路径，保持 5180 本地测试与预览地址不变。
export default defineConfig(({ command }) => ({
  base: command === 'build' ? './' : '/',
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [vue(), startupBanner()],
  resolve: {
    alias: {
      '@kwebdoc/core': fileURLToPath(new URL('../../../kwebdoc-core/dist/index.js', import.meta.url)),
      '@kwebdoc/vue/style.css': fileURLToPath(new URL('../../packages/vue/dist/style.css', import.meta.url)),
      '@kwebdoc/vue': fileURLToPath(new URL('../../packages/vue/dist/index.js', import.meta.url)),
    },
  },
  // 「只读模式查看文档」直接请求同域 public/sample.docx，无需远程代理。
  server: {
    port: 5180,
    host: '127.0.0.1',
    // 允许访问相邻仓库（core）与本仓库的库包目录
    fs: { allow: [fileURLToPath(new URL('../../../', import.meta.url)), fileURLToPath(new URL('../../', import.meta.url))] },
  },
  build: { outDir: fileURLToPath(new URL('../../dist', import.meta.url)), emptyOutDir: true },
}))
