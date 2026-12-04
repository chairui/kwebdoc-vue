// @kwebdoc/vue 类型声明
import type { DefineComponent, Ref } from 'vue'
import type {
  DocJson, EditorState, KwebDocConfig, ImportProgress,
  KwebDocInstance, EventName, Command,
  SaveCallbackResult, SaveCallbackStartPayload, SaveCallbackDonePayload, SaveCallbackErrorPayload,
} from '@kwebdoc/core'

export interface EditorRuntime {
  ui: EditorState
  locale: Ref<string>
  appConfig: KwebDocConfig
  portalTarget: string | HTMLElement
  getDoc(): string | null
  setDoc(doc: DocJson | string, opts?: { resetHistory?: boolean; scrollTop?: boolean }): void
  runCmd(command: Command, arg?: unknown): boolean
  getEditor(): any
  t(key: string, params?: Record<string, string>): string
  setLocale(lang: string): void
  setReadOnly(value: boolean): void
  openDocFromUrl(url: string): Promise<string | null>
  setIntegrationConfig(patch: Partial<KwebDocConfig>): void
  on(event: EventName, listener: (payload?: any) => void): () => void
  off(event: EventName, listener?: (payload?: any) => void): void
  initEditor(pagesEl: HTMLElement, imeEl: HTMLElement): void
  destroyEditor(): void
  applyMenuConfig(): void
  applyI18n(root?: HTMLElement): void
}

export interface KwebDocEditorProps {
  doc?: DocJson | null
  readOnly?: boolean
  locale?: string
  menus?: KwebDocConfig['menus']
  messages?: KwebDocConfig['messages']
  config?: KwebDocConfig & { demo?: Record<string, unknown> }
  title?: string
  toolbar?: boolean | { compactBreakpoint?: number }
  titlebar?: boolean
  statusbar?: boolean
  portalTarget?: string | HTMLElement
  storageKey?: string | null
  outlineOffset?: number
  /** 完整 .docx 文件 URL；优先于 doc 与本地快照 */
  documentUrl?: string | null
  /** 手动保存回调 URL；自动保存不触发 */
  saveCallbackUrl?: string | null
  documentUrlCredentials?: 'same-origin' | 'include' | 'omit'
  saveCallbackCredentials?: 'same-origin' | 'include' | 'omit'
  saveCallbackField?: string
}

export interface KwebDocEditorEmits {
  'update:doc': [doc: DocJson]
  change: [payload: { doc: DocJson; source: string }]
  selectionChange: [payload: { state: EditorState }]
  save: [payload: { at: string }]
  saveCallbackStart: [payload: SaveCallbackStartPayload]
  saveCallbackDone: [payload: SaveCallbackDonePayload]
  saveCallbackError: [payload: SaveCallbackErrorPayload]
  importProgress: [payload: ImportProgress]
  importStart: [payload: { name: string }]
  importDone: [payload: { doc: DocJson }]
  importError: [payload: { error: Error }]
  exportDone: [payload: { blob: Blob }]
  exportError: [payload: { error: Error }]
  command: [payload: { command: Command; allowed: boolean }]
  dialog: [payload: { kind: string; open: boolean }]
  localeChange: [payload: { language: string }]
  error: [payload: { error: Error; context?: string }]
}

export interface KwebDocHandle {
  getDoc(): string | null
  setDoc(doc: DocJson | string, opts?: { resetHistory?: boolean }): void
  getState(): EditorState
  exec(command: Command, arg?: unknown): boolean
  canExec(command: Command): boolean
  importDocx(file: File | Blob): Promise<DocJson | null>
  exportDocx(): Promise<Blob | null>
  save(): Promise<SaveCallbackResult | null>
  openDocFromUrl(url: string): Promise<string | null>
  setIntegrationConfig(patch: Partial<KwebDocConfig>): void
  setLocale(lang: string): void
  setReadOnly(value: boolean): void
  focus(): void
  getEditor(): any
}

export const KwebDocEditor: DefineComponent<KwebDocEditorProps, KwebDocEditorEmits>
export const KWEB_EDITOR_KEY: symbol
export function useKwebEditor(): EditorRuntime
export function provideKwebEditor(runtime: EditorRuntime): EditorRuntime
export function createEditorRuntime(options?: Partial<KwebDocConfig> & Record<string, unknown>): EditorRuntime

export const install: (app: { component(name: string, comp: unknown): void }) => void
export default { install, KwebDocEditor }

// 子组件（高级用法）
export const Toolbar: DefineComponent<Record<string, unknown>, Record<string, unknown>>
export const EditorView: DefineComponent<Record<string, unknown>, Record<string, unknown>>
export const FindReplacePanel: DefineComponent<Record<string, unknown>, Record<string, unknown>>
export const StatusBar: DefineComponent<Record<string, unknown>, Record<string, unknown>>
export const TableMenu: DefineComponent<Record<string, unknown>, Record<string, unknown>>
export const ImgMenu: DefineComponent<Record<string, unknown>, Record<string, unknown>>
export const ContextMenu: DefineComponent<Record<string, unknown>, Record<string, unknown>>
export const OutlinePanel: DefineComponent<Record<string, unknown>, Record<string, unknown>>
export const EditorDialog: DefineComponent<Record<string, unknown>, Record<string, unknown>>
