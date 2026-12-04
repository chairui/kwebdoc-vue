<template>
  <div class="app-root kwebdoc-editor" ref="rootEl">
    <!-- 顶部标题栏 -->
    <div class="titlebar" v-if="titlebar">
      <div class="brand">kweb<span class="brand-thin">doc</span></div>
      <input
        class="doc-title"
        :value="displayTitle"
        spellcheck="false"
        @change="onTitleChange"
      >
      <div class="title-actions">
        <!-- 语言下拉：与其他下拉菜单统一为 kdocs 风格 dd-panel -->
        <div class="dd lang-dd">
          <button class="dd-btn lang-btn" :class="{ on: langOpen }" title="语言 / Language" data-testid="language-btn" @mousedown.prevent.stop="langOpen = !langOpen">
            <span class="lab">{{ ui.language === 'en-US' ? 'EN' : '中文' }}</span>
            <i class="ri-arrow-down-s-line arrow"></i>
          </button>
          <div v-if="langOpen" class="dd-panel lang-panel" data-panel="language">
            <div class="dd-item" :class="{ checked: ui.language === 'zh-CN' }" @mousedown.prevent.stop="pickLanguage('zh-CN')"><i class="ri-check-line check"></i>中文</div>
            <div class="dd-item" :class="{ checked: ui.language === 'en-US' }" @mousedown.prevent.stop="pickLanguage('en-US')"><i class="ri-check-line check"></i>EN</div>
          </div>
        </div>
        <!-- 测试兼容镜像：保留原生 select 的接口（inputValue/selectOption），可见性由自定义下拉替代 -->
        <select class="lang-select-mirror" :value="ui.language" data-testid="language-switch" tabindex="-1" aria-hidden="true" @change="onLanguageChange">
          <option value="zh-CN">中文</option><option value="en-US">EN</option>
        </select>
        <button @click="runCmd('save')" title="保存到浏览器本地"><i class="ri-save-line"></i>保存</button>
        <button @click="runCmd('import')" title="导入 .docx"><i class="ri-file-upload-line"></i>导入 docx</button>
        <button @click="runCmd('export')" title="导出为 .docx"><i class="ri-file-download-line"></i>导出 docx</button>
        <input type="file" ref="docxInput" accept=".docx" hidden @change="onDocxPicked">
        <input type="file" ref="imgInput" accept="image/*" hidden @change="onImagePicked">
        <input type="file" ref="imgReplaceInput" accept="image/*" hidden @change="onImageReplacePicked">
      </div>
      <slot name="titlebar-actions" />
    </div>

    <Toolbar v-if="toolbar" />
    <slot name="toolbar-extra" />

    <!-- 查找替换面板（kdocs 风格，固定定位浮层） -->
    <FindReplacePanel />

    <!-- 主体 -->
    <EditorView />

    <!-- 表格浮动菜单（光标在单元格内时出现） -->
    <TableMenu />

    <!-- 图片浮动菜单（选中图片后出现） -->
    <ImgMenu />

    <!-- 表格右键菜单 -->
    <ContextMenu />

    <StatusBar v-if="statusbar" />

    <!-- 插入对话框 -->
    <EditorDialog v-if="ui.dialog" />

    <!-- 大文件导入加载动画 -->
    <Transition name="import-fade">
      <div v-if="ui.importing" class="import-overlay" data-testid="import-loading">
        <div class="import-card">
          <div class="import-spinner"></div>
          <div class="import-text">{{ ui.importText || '正在导入文档…' }}</div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { createEditorRuntime } from './runtime.ts'
import { provideKwebEditor } from './useKwebEditor.ts'
import Toolbar from './components/Toolbar.vue'
import FindReplacePanel from './components/FindReplacePanel.vue'
import EditorView from './components/EditorView.vue'
import StatusBar from './components/StatusBar.vue'
import TableMenu from './components/TableMenu.vue'
import ImgMenu from './components/ImgMenu.vue'
import ContextMenu from './components/ContextMenu.vue'
import EditorDialog from './components/EditorDialog.vue'

const props = defineProps({
  doc: { type: [String, null], default: null },
  readOnly: { type: Boolean, default: undefined },
  locale: { type: String, default: undefined },
  menus: { type: Object, default: () => ({}) },
  messages: { type: Object, default: () => ({}) },
  config: { type: Object, default: () => ({}) },
  title: { type: String, default: undefined },
  toolbar: { type: [Boolean, Object], default: true },
  titlebar: { type: Boolean, default: true },
  statusbar: { type: Boolean, default: true },
  portalTarget: { type: [String, Object], default: undefined },
  storageKey: { type: [String, null], default: undefined },
  outlineOffset: { type: Number, default: undefined },
  // 集成接口：完整 .docx 文件 URL；配置后优先于 doc / 本地快照
  documentUrl: { type: String, default: undefined },
  // 集成接口：手动保存回调 URL；自动保存不触发
  saveCallbackUrl: { type: String, default: undefined },
  documentUrlCredentials: { type: String, default: undefined },
  saveCallbackCredentials: { type: String, default: undefined },
  saveCallbackField: { type: String, default: undefined },
})

const emit = defineEmits([
  'update:doc', 'change', 'selectionChange', 'save',
  'saveCallbackStart', 'saveCallbackDone', 'saveCallbackError',
  'importProgress', 'importStart', 'importDone', 'importError',
  'exportDone', 'exportError', 'command', 'dialog', 'localeChange', 'error',
])

// ---- 归一化 options：独立 props 优先于 config，再由 demo 专属字段补全 ----
const merged = { ...(props.config || {}) }
const pick = (k, v) => { if (v !== undefined && v !== null) merged[k] = v }
pick('language', props.locale)
pick('readOnly', props.readOnly)
pick('menus', Object.keys(props.menus || {}).length ? props.menus : undefined)
pick('messages', Object.keys(props.messages || {}).length ? props.messages : undefined)
pick('storageKey', props.storageKey)
pick('portalTarget', props.portalTarget)
pick('outlineOffset', props.outlineOffset)
pick('initialDoc', props.doc)
pick('documentUrl', props.documentUrl)
pick('saveCallbackUrl', props.saveCallbackUrl)
pick('documentUrlCredentials', props.documentUrlCredentials)
pick('saveCallbackCredentials', props.saveCallbackCredentials)
pick('saveCallbackField', props.saveCallbackField)

// demo 兼容行为：由宿主通过 config.demo 显式开启，库默认关闭。
// 这样库本身不发 fetch、不写 localStorage、不挂 window.__kwebEd。
const demo = props.config?.demo || {}
Object.assign(merged, {
  debugHook: demo.debugHook ?? false,
  legacyStorageKey: demo.legacyStorageKey ?? null,
  localeKey: demo.localeKey ?? null,
  configUrl: demo.configUrl ?? null,
  domI18n: demo.domI18n ?? false,
  viewportId: demo.viewportId ?? null,
})

const runtime = createEditorRuntime(merged)
provideKwebEditor(runtime)
const {
  ui, runCmd, getEditor, initEditor, destroyEditor, refreshTableAnchor,
  importDocxFile, insertImageFile, replaceImageFile, openFind, setTitle,
  applyMenuConfig, applyI18n, startI18nObserver, stopI18nObserver,
  applyAppConfig, setLocale, on, off, getDoc, setDoc, setReadOnly,
  saveLocal, openDocFromUrl, setIntegrationConfig,
} = runtime

const rootEl = ref(null)
const langOpen = ref(false)
const docxInput = ref(null)
const imgInput = ref(null)
const imgReplaceInput = ref(null)
const displayTitle = computed(() => props.title !== undefined ? props.title : ui.title)

// ---- core 事件 → Vue emits ----
const forward = [
  ['change', 'change'], ['save', 'save'],
  ['saveCallbackStart', 'saveCallbackStart'], ['saveCallbackDone', 'saveCallbackDone'],
  ['saveCallbackError', 'saveCallbackError'],
  ['importStart', 'importStart'],
  ['importProgress', 'importProgress'], ['importDone', 'importDone'],
  ['importError', 'importError'], ['exportDone', 'exportDone'],
  ['exportError', 'exportError'], ['command', 'command'], ['dialog', 'dialog'],
  ['localeChange', 'localeChange'], ['error', 'error'],
]
const unsub = []
for (const [from, to] of forward) {
  unsub.push(on(from, (payload) => {
    emit(to, payload)
    if (to === 'change') emit('update:doc', payload?.doc)
  }))
}

// 宿主后续更新 config（含 documentUrl / saveCallbackUrl）时同步到 runtime。
watch(() => props.config, (cfg) => { if (cfg) setIntegrationConfig(cfg) })

function onTitleChange(e) { setTitle(e.target.value) }
function pickLanguage(lang) {
  setLocale(lang)
  langOpen.value = false
  nextTick(() => { applyMenuConfig(); applyI18n() })
}
function onLanguageChange(e) {
  setLocale(e.target.value)
  nextTick(() => { applyMenuConfig(); applyI18n() })
}
function onDocMouseDownForLang(e) {
  if (langOpen.value && !e.target.closest('.lang-dd')) langOpen.value = false
}

// 语言切换后：DOM 翻译 + 重新套用菜单配置（demo 开启 domI18n 时生效）
watch(() => ui.language, () => { nextTick(() => { applyMenuConfig(); applyI18n() }) })
// 独立 readOnly prop 或 config.readOnly 变化后同步到引擎；显式 prop 优先。
watch(
  () => props.readOnly ?? props.config?.readOnly,
  (val) => { if (val !== undefined) setReadOnly(!!val) },
)

onMounted(() => {
  // viewport getter 指向组件内部（库模式无需 #viewport）
  runtime._setViewportGetter(() => rootEl.value?.querySelector('.viewport') || (demo.viewportId ? document.getElementById(demo.viewportId) : null))
  // 宿主已读取配置（无 configUrl）时，显式应用菜单/语言/只读
  if (!demo.configUrl && props.config && Object.keys(props.config).length) {
    applyAppConfig(props.config)
  } else {
    ui.language = merged.language || 'zh-CN'
  }
  applyMenuConfig()
  nextTick(() => applyI18n())
  startI18nObserver()

  // 文件选择：由命令驱动
  on('open-docx-picker', () => docxInput.value?.click())
  on('open-image-picker', () => imgInput.value?.click())
  on('open-image-replace', () => imgReplaceInput.value?.click())

  // 视口空白处点击保持 IME 焦点
  const viewport = rootEl.value?.querySelector('.viewport')
  viewport?.addEventListener('mousedown', onViewportMouseDown)

  // 全局快捷键 / 拖放 / 焦点（宿主级，组件卸载时解绑）
  document.addEventListener('dragover', preventDrag)
  document.addEventListener('drop', onDrop)
  window.addEventListener('focus', onFocus)
  document.addEventListener('keydown', onGlobalKey)
  document.addEventListener('mousedown', onDocMouseDownForLang)
})

onBeforeUnmount(() => {
  off('open-docx-picker')
  off('open-image-picker')
  off('open-image-replace')
  unsub.forEach((fn) => fn && fn())
  const viewport = rootEl.value?.querySelector('.viewport')
  viewport?.removeEventListener('mousedown', onViewportMouseDown)
  document.removeEventListener('dragover', preventDrag)
  document.removeEventListener('drop', onDrop)
  window.removeEventListener('focus', onFocus)
  document.removeEventListener('keydown', onGlobalKey)
  document.removeEventListener('mousedown', onDocMouseDownForLang)
  stopI18nObserver()
  destroyEditor()
})

function onViewportMouseDown() {
  setTimeout(() => {
    const ed = getEditor()
    if (ed && ed._hfEdit) return
    ed?.focusIME()
  }, 0)
}
function onGlobalKey(e) {
  if (!(e.ctrlKey || e.metaKey)) return
  const k = e.key.toLowerCase()
  if (k === 'f') { e.preventDefault(); openFind('find') }
  else if (k === 'h') { e.preventDefault(); openFind('replace') }
}
function preventDrag(e) { e.preventDefault() }
function onDrop(e) {
  e.preventDefault()
  const file = e.dataTransfer?.files?.[0]
  if (file && /\.docx$/i.test(file.name)) importDocxFile(file).catch((err) => runtime._reportError(err, 'importDocx'))
}
function onFocus() { getEditor()?.focusIME() }
function onDocxPicked(e) {
  const file = e.target.files[0]
  if (file) importDocxFile(file).catch((err) => runtime._reportError(err, 'importDocx'))
  e.target.value = ''
}
function onImagePicked(e) {
  const file = e.target.files[0]
  if (file) insertImageFile(file)
  e.target.value = ''
}
function onImageReplacePicked(e) {
  const file = e.target.files[0]
  if (file) replaceImageFile(file)
  e.target.value = ''
}

// ---- 受控 doc：外部传入时回写 ----
watch(() => props.doc, (val) => {
  // 远程 URL 打开模式下，不让受控 doc 覆盖刚下载的文档。
  if (props.documentUrl || (props.config as any)?.documentUrl) return
  if (val && val !== getDoc()) setDoc(val, { resetHistory: false })
})

defineExpose({
  getDoc, setDoc,
  getState: () => ({ ...ui }),
  exec: runCmd,
  canExec: () => true,
  importDocx: importDocxFile,
  exportDocx: async () => {
    const { exportDocx } = await import('@kwebdoc/core')
    const ed = getEditor()
    if (!ed) return null
    const blob = await exportDocx(ed.doc)
    emit('exportDone', { blob })
    return blob
  },
  save: () => saveLocal(true),
  openDocFromUrl,
  setIntegrationConfig,
  setLocale,
  setReadOnly,
  focus: () => getEditor()?.focusIME(),
  getEditor,
})
</script>
