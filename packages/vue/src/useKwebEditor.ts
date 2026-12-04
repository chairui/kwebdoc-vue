// ============================================================
// 注入式 useKwebEditor
// 子组件不再直接 import 模块级单例，而是从最近的 <KwebDocEditor>
// provide 的 runtime 实例读取状态与命令。一个 runtime 对应一个编辑器实例。
// ============================================================
import { inject, provide } from 'vue'

export const KWEB_EDITOR_KEY = Symbol('kwebdoc-editor-runtime')

// 提供一个 runtime（由 KwebDocEditor 调用）
export function provideKwebEditor(runtime) {
  provide(KWEB_EDITOR_KEY, runtime)
  return runtime
}

// 注入 runtime；未包裹在 KwebDocEditor 内时给出明确错误
export function useKwebEditor() {
  const runtime = inject(KWEB_EDITOR_KEY, null)
  if (!runtime) {
    throw new Error('[kwebdoc/vue] useKwebEditor() 必须在 <KwebDocEditor> 内部使用')
  }
  return runtime
}

export { createEditorRuntime } from './runtime.ts'
