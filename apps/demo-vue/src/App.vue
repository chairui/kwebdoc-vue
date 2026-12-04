<template>
  <div v-if="isEditor" class="kw-editor-shell">
    <KwebDocEditor ref="editorRef" :doc="BLANK_DOC" :config="editorConfig" style="height: 100vh" @change="onChange" />
  </div>
  <Landing v-else />
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { KwebDocEditor } from '@kwebdoc/vue'
import { readIntegrationParams } from '@kwebdoc/core'
import Landing from './Landing.vue'
import {
  BLANK_DOC, fetchSampleFile, isSampleForced, isReadOnlyForced, markSampleLoaded,
  waitForEditor,
} from './sample-doc.ts'

const props = defineProps({
  config: { type: Object, default: null },
})

// 简单 hash 路由：#/ 为宣传页，#/editor 为编辑器，避免引入额外路由依赖。
const hash = ref(typeof window === 'undefined' ? '' : window.location.hash)
const isEditor = computed(() => hash.value === '#/editor' || hash.value.startsWith('#/editor?'))
// 集成入口：支持 ?documentUrl=... / #/editor?fileUrl=... / ?saveCallbackUrl=...
// 参数解析由 core 的纯函数完成，库本身不主动读 window.location。
const integration = computed(() => readIntegrationParams(
  typeof window === 'undefined' ? '' : window.location.search,
  hash.value,
))
const editorRef = ref(null)

// 不启用文档持久化：每次进入编辑器都是完全空白页，不恢复上次导入/编辑过的文档。
const SAMPLE_STORAGE = { storageKey: null as string | null, legacyStorageKey: 'kweb-writer-vue-doc' }

async function loadSample(): Promise<void> {
  const file = await fetchSampleFile()
  const ready = await waitForEditor(() => editorRef.value)
  if (!ready) throw new Error('编辑器尚未就绪')
  await editorRef.value.importDocx(file)
  markSampleLoaded()
}

// 进入编辑器默认打开空白文档；仅 #/editor?sample=1 显式载入示例。
async function maybeLoadSample(): Promise<void> {
  if (!isEditor.value || integration.value.documentUrl || !isSampleForced()) return
  await nextTick()
  try { await loadSample() } catch (err) { console.warn('[demo] 载入 sample.docx 失败：', err) }
}

const syncHash = () => {
  hash.value = window.location.hash
  maybeLoadSample()
}

onMounted(() => {
  window.addEventListener('hashchange', syncHash)
  maybeLoadSample()
})
onUnmounted(() => {
  window.removeEventListener('hashchange', syncHash)
  document.body.classList.remove('kw-editor-mode')
})
watch(isEditor, (value) => document.body.classList.toggle('kw-editor-mode', value), { immediate: true })

// 演示站配置：演示站需要 window.__kwebEd、localStorage、DOM 翻译、config.json 等兼容行为，
// 全部通过 config.demo 显式开启（库默认关闭）。
const editorConfig = computed(() => {
  // URL 参数优先于 config.json，便于集成方直接拼链接打开指定文件。
  const documentUrl = integration.value.documentUrl
  const readOnly = isReadOnlyForced(hash.value) || !!(props.config?.readOnly)
  return {
    ...(props.config || {}),
    ...(documentUrl ? { documentUrl } : {}),
    ...(integration.value.saveCallbackUrl ? { saveCallbackUrl: integration.value.saveCallbackUrl } : {}),
    // URL 的 readOnly=1 用于展示页「只读模式查看文档」，优先于 config.json。
    readOnly,
    // storageKey 为 null：禁用 autosave 与本地恢复，确保每次进入都是空白页。
    storageKey: SAMPLE_STORAGE.storageKey,
    demo: {
      debugHook: true,
      legacyStorageKey: SAMPLE_STORAGE.legacyStorageKey,
      localeKey: 'kwebdoc-locale',
      configUrl: null, // main.js 已读取 config.json
      domI18n: true,
      viewportId: 'viewport',
    },
  }
})

function onChange(payload) {
  // 演示站可在此时做外部同步；库本身不写 localStorage，持久化由 storageKey 决定
  void payload
}
</script>
