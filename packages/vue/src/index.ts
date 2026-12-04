// @kwebdoc/vue 公共入口
import KwebDocEditor from './KwebDocEditor.vue'

export { KwebDocEditor }
export { createEditorRuntime } from './runtime.ts'
export {
  KWEB_EDITOR_KEY, useKwebEditor, provideKwebEditor,
} from './useKwebEditor.ts'

// 组件（供高级用法单独引入）
export { default as Toolbar } from './components/Toolbar.vue'
export { default as EditorView } from './components/EditorView.vue'
export { default as FindReplacePanel } from './components/FindReplacePanel.vue'
export { default as StatusBar } from './components/StatusBar.vue'
export { default as TableMenu } from './components/TableMenu.vue'
export { default as ImgMenu } from './components/ImgMenu.vue'
export { default as ContextMenu } from './components/ContextMenu.vue'
export { default as OutlinePanel } from './components/OutlinePanel.vue'
export { default as EditorDialog } from './components/EditorDialog.vue'

// Vue 插件式安装（可选）
export const install = (app) => {
  app.component('KwebDocEditor', KwebDocEditor)
}
export default { install, KwebDocEditor }
