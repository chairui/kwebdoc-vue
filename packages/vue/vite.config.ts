import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs'

// 将自动抽取的 scoped CSS + 全局样式 + 自包含图标字体合并为单个 dist/style.css，
// 保证消费者只需 import '@kwebdoc/vue/style.css' 即可获得完整样式（含图标，无需 remixicon）。
function mergeStyle() {
  return {
    name: 'kwebdoc-merge-style',
    closeBundle() {
      const distDir = fileURLToPath(new URL('./dist', import.meta.url))
      const target = distDir + '/style.css'
      const extracted = distDir + '/vue.css'
      const globalCss = readFileSync(fileURLToPath(new URL('./src/style.css', import.meta.url)), 'utf-8')
      const iconsCss = readFileSync(fileURLToPath(new URL('./src/icons.css', import.meta.url)), 'utf-8')
      const scoped = existsSync(extracted) ? readFileSync(extracted, 'utf-8') : ''
      writeFileSync(target, scoped + '\n/* ---- global component styles ---- */\n' + globalCss + '\n/* ---- icons (self-contained) ---- */\n' + iconsCss, 'utf-8')
      // 图标字体随包发布（CSS 内以 ./fonts/remixicon.woff2 相对引用）
      mkdirSync(distDir + '/fonts', { recursive: true })
      copyFileSync(
        fileURLToPath(new URL('./src/fonts/remixicon.woff2', import.meta.url)),
        distDir + '/fonts/remixicon.woff2',
      )
      // 类型声明
      const dts = readFileSync(fileURLToPath(new URL('./src/index.d.ts', import.meta.url)), 'utf-8')
      writeFileSync(distDir + '/index.d.ts', dts, 'utf-8')
    },
  }
}

export default defineConfig({
  plugins: [vue(), mergeStyle()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: 'src/index.ts',
      formats: ['es', 'cjs'],
      cssFileName: 'vue',
      fileName: (format) => format === 'es' ? 'index.js' : 'index.cjs',
    },
    rollupOptions: {
      external: ['vue', '@kwebdoc/core'],
      output: { exports: 'named' },
    },
  },
})
