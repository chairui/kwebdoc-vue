// ============================================================
// createEditorRuntime —— @kwebdoc/vue 实例级运行时
// 由旧 useKwebEditor.js + i18n.js + config.js 整合而来：
//   模块级单例 ui / locale / appConfig / listeners / ed 全部闭包化，
//   一个 runtime 实例对应一个编辑器实例，多实例互不干扰。
// demo 所需的兼容行为（debugHook / localStorage / DOM i18n / config.json）
// 全部通过 options 显式开启，库默认关闭。
// ============================================================
import { reactive, ref, markRaw } from 'vue'
import * as M from '@kwebdoc/core'
import {
  Editor, FONT_SIZE_STEPS, DEFAULT_NUMBERING, findAll, FIND_OPTIONS_DEFAULT,
  importDocx, exportDocx, buildDocxBlob, fetchDocxFile, postDocxAttachment,
  createI18n, isMenuVisible as coreMenuVisible,
  isMenuEnabled as coreMenuEnabled,
} from '@kwebdoc/core'

export function createEditorRuntime(options = {}) {
  const opts = {
    // 兼容开关（默认关闭，demo 侧显式开启）
    debugHook: false,          // true 时挂 (window as any).__kwebEd
    storageKey: null,          // null 禁用本地存储；demo 传 'kwebdoc-vue-doc'
    legacyStorageKey: null,    // 旧 key 迁移
    localeKey: null,           // null 不持久化语言
    configUrl: null,           // null 不 fetch config.json
    domI18n: false,            // true 时启用 DOM 翻译 + MutationObserver（demo 兼容）
    portalTarget: 'body',      // Teleport 目标
    viewportId: null,          // demo 传 'viewport'，库用容器查询
    onError: null,             // (error, context) => void
    onRequestFile: null,       // (kind) => File | null | Promise<File|null>
    language: 'zh-CN',
    readOnly: false,
    menus: {},
    messages: {},
    initialDoc: null,
    // 集成接口：远程文档 URL / 手动保存回调 URL（由宿主显式传入）
    documentUrl: null,
    documentUrlCredentials: 'same-origin',
    saveCallbackUrl: null,
    saveCallbackField: 'file',
    saveCallbackCredentials: 'same-origin',
    ...options,
  }

  // ---- 持久化（storageKey 为 null 时完全禁用） ----
  const SAVE_KEY = opts.storageKey
  const LEGACY_SAVE_KEY = opts.legacyStorageKey
  let documentUrl = opts.documentUrl || null
  let documentUrlCredentials = opts.documentUrlCredentials || 'same-origin'
  let saveCallbackUrl = opts.saveCallbackUrl || null
  let saveCallbackField = opts.saveCallbackField || 'file'
  let saveCallbackCredentials = opts.saveCallbackCredentials || 'same-origin'
  let loadedDocumentUrl = null
  let saveSequence = 0
  function lsGet(key) { try { return localStorage.getItem(key) } catch (e) { return null } }
  function lsSet(key, val) { try { localStorage.setItem(key, val); return true } catch (e) { return false } }
  function lsRemove(key) { try { localStorage.removeItem(key) } catch (e) { /* ignore */ } }
  function reportError(err, context) {
    if (typeof opts.onError === 'function') opts.onError(err, context)
    emit('error', { error: err, context })
  }


  // viewport 元素查询：优先使用注入的 getter（组件 ref），兜底 document 查询
  let getViewport = () => (opts.viewportId ? document.getElementById(opts.viewportId) : null)

  // 响应式 UI 状态（实例级）
const ui = reactive({
  title: '未命名文档',
  page: 1,
  pages: 1,
  chars: 0,
  selChars: 0,      // 当前选中的字符数（有选区时右下角显示）
  canUndo: false,   // 撤销栈非空：工具栏撤销按钮可用态
  canRedo: false,   // 重做栈非空：工具栏重做按钮可用态
  language: 'zh-CN', // 界面语言：zh-CN | en-US
  readOnly: false,   // 只读模式：禁止编辑文档
  importing: false,  // docx 导入中（用于加载动画）
  importText: '',    // 导入阶段提示文案
  zoom: 1,
  // 当前光标处格式状态（高亮工具栏）
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  vertAlign: null as string | null, // 光标处上标/下标：'super' | 'sub' | null
  // kdocs 风格下拉当前值
  fontName: null,      // 光标处字体 css 值（null=默认宋体）
  fontSize: null,      // 光标处字号 pt
  heading: 'p',        // 光标处段落类型 p/heading1..5
  align: 'left',       // 光标处段落对齐 left/center/right/justify（工具栏对齐下拉当前项）
  bullet: null,        // 光标处项目符号 null|disc|arrow|check|diamond|square|diamondOutline|diamondDot（旧值 circle/squareBold 兼容）
  numbering: null,     // 光标处编号样式 null | numbering.js 中的 style id
  autoNumbering: true, // 「输入时应用自动编号」开关（kdocs 默认开启）
  lineSpacing: 'auto:1', // 'auto:x' | 'exact:x'
  fontColor: null,     // 光标处字体颜色 hex（null=自动黑）
  hl: null,            // 光标处突出显示 hex（null=无）
  // 保存状态
  saveLabel: '',
  // 大纲面板
  outlineOpen: false,
  outline: [], // [{uid, level, text}]
  // 弹窗（替代 prompt 的自定义对话框）
  dialog: null, // {kind:'table'|'header'|'footer'|'imgsize'|'linespacing'|'pagenum', value, extra}
  // 表格浮动菜单（光标在单元格内时出现）
  tableActive: false,
  tableAnchor: null, // {left, top, bottom, right, width} 视口坐标
  tableRangeLabel: '', // 单元格选区尺寸，如 "2×3"
  // 表格右键菜单
  ctxMenu: null, // {x, y, items:[{label, icon, cmd, arg, danger, disabled, sep}]}
  // 图片编辑态（点选图片后浮动工具条）
  imgActive: false,
  imgAnchor: null, // {left, top, width, height, w, h} 视口坐标
  imgCrop: false,
  imgWrap: null, // 当前选中图片的环绕方式 inline/square/topBottom/behind/front
  // 页面设置（当前光标所在节）
  pageOrient: 'portrait',   // portrait | landscape
  pageSizeName: 'A4',
  pageLabel: 'A4 · 纵向',
  pageScope: 'section',     // 'section' 当前节 | 'all' 整篇
  // 页眉页脚配置镜像（弹窗表单用）
  hfHeader: null,
  hfFooter: null,
  hfEditing: null,     // 就地编辑中的页眉/页脚（工具栏格式命令路由用）
  // 查找替换面板（kdocs 风格：查找 ⌘F / 替换 ⌘H）
  findOpen: false,
  findTab: 'find',           // 'find' | 'replace'
  findQuery: '',
  findReplace: '',
  findOptions: { ...FIND_OPTIONS_DEFAULT },
  findMode: 'exact',         // 'exact' | 'fuzzy'
  findMatches: [],           // [{pid,start,end,text,paraText,preview}]
  findIndex: -1,             // 当前命中项下标
  findResultsOpen: true,
  // 格式刷（kdocs 风格：单击一次 / 双击连续，Esc 退出）
  formatPainter: false,
  formatPainterContinuous: false,
})

// 用 options 初始化 UI 默认值
ui.language = opts.language
ui.readOnly = !!opts.readOnly

let ed = null
let pageTimer = null

function getEditor() {
  return ed
}

// ---------- 初始化 ----------
function initEditor(container, imeInput) {
  if (ed) return ed
  ed = markRaw(new Editor(container, imeInput, onEngineState))
  // 只读配置在 App 挂载前已加载，Editor 创建后立即同步
  ed.readOnly = !!ui.readOnly
  if (imeInput) imeInput.readOnly = !!ui.readOnly
  // 调试/自动化测试钩子
  if (opts.debugHook && typeof window !== 'undefined') (window as any).__kwebEd = ed
  // 浮动条「页码设置」→ 打开 kdocs 风格页码设置面板（保留编辑域）
  ed.onRequestPageNum = (kind, pageIdx) => openPageNumDialog(kind, pageIdx)

  let doc = null
  // 集成场景：documentUrl 优先于 initialDoc 与本地快照，保证远程文件一定被打开。
  if (!documentUrl && opts.initialDoc) {
    try { doc = M.deserialize(opts.initialDoc) } catch (e) { reportError(e, 'initialDoc') }
  }
  try {
    // 配置了 documentUrl 时不读本地快照，避免旧文档闪现后再被远程文件覆盖。
    let saved = !doc && SAVE_KEY && !documentUrl ? lsGet(SAVE_KEY) : null
    if (!saved && SAVE_KEY && !documentUrl) {
      // 品牌改名后平滑迁移旧 key，避免用户已保存的本地文档丢失
      // storageKey 为 null（禁用持久化）时连旧 key 也不读，保证每次进入都是空白页。
      const legacy = LEGACY_SAVE_KEY ? lsGet(LEGACY_SAVE_KEY) : null
      if (legacy) {
        lsSet(SAVE_KEY, legacy)
        LEGACY_SAVE_KEY && lsRemove(LEGACY_SAVE_KEY)
        saved = legacy
      }
    }
    if (saved) doc = M.deserialize(saved)
  } catch (e) { /* 容量超限等情况忽略 */ }
  if (!doc) doc = documentUrl ? M.newDoc() : M.defaultDoc()
  ui.title = doc.title || '未命名文档'
  ed.loadDoc(doc)
  ed.focusIME()
  if (documentUrl) {
    loadedDocumentUrl = documentUrl
    openDocFromUrl(documentUrl)
  }

  // 光标页码跟踪（布局随时变化，500ms 轮询即可）
  pageTimer = setInterval(() => {
    if (!ed.layout) return
    ed.layout.pages.forEach((pg, i) => {
      for (const it of pg.body) {
        if ((it.kind === 'line' || it.kind === 'tableline') && it.para && it.para.uid === ed.caret.pid) {
          ui.page = i + 1
          return
        }
      }
    })
  }, 500)
  syncUi()
  return ed
}

function destroyEditor() {
  if (pageTimer) clearInterval(pageTimer)
  ed = null
}

// ---------- 引擎 → UI 状态同步 ----------
function onEngineState(ev) {
  if (ev && ev.action === 'contextmenu') {
    ui.ctxMenu = { x: ev.x, y: ev.y, items: ev.items }
    return
  }
  if (ev && ev.action === 'contextmenu-close') { ui.ctxMenu = null; return }
  // 点击 / 拖选只改选区：跳过 docStats、大纲等全量遍历（大文档上 ~20ms/次）
  syncUi(!!(ev && ev.selectionOnly))
  if (!ev || ev.action === 'autosave') saveLocal()
}

function syncUi(selectionOnly?: any) {
  if (!ed) return
  ui.pages = ed.layout ? ed.layout.pages.length : 1
  ui.zoom = ed.zoom
  // 撤销/重做可用性：与引擎栈同步，按钮据此禁用（kdocs：栈空时置灰）
  ui.canUndo = typeof ed.canUndo === 'function' ? ed.canUndo() : ed.undoStack.length > 0
  ui.canRedo = typeof ed.canRedo === 'function' ? ed.canRedo() : ed.redoStack.length > 0
  // Vue 的 :disabled 绑定与 applyMenuConfig 的 DOM 直写会互相覆盖；
  // 每次状态同步后统一按「配置 ∧ 栈可用性」重算，保证两条路径一致。
  syncHistoryButtons(document.body)
  // 字数统计：遍历全文（含表格单元格），点击/拖选不改文档时无需重算
  if (!selectionOnly) ui.chars = M.docStats(ed.doc).chars
  // 选区字符数：拖选只触发 selectionOnly，也要实时刷新；页眉编辑态读 DOM 选区
  ui.selChars = ed._hfEdit
    ? ((window.getSelection()?.toString() || '').replace(/[\uFFFC\u200B]/g, '').length)
    : (ed.selectionCharCount ? ed.selectionCharCount() : 0)
  // 页眉/页脚就地编辑态：工具栏格式状态取自编辑框选区（富文本）
  ui.hfEditing = ed._hfEdit ? ed._hfEdit.kind : null
  ui.formatPainter = !!ed._formatPainter
  ui.formatPainterContinuous = !!(ed._formatPainter && ed._formatPainter.continuous)
  const baseSt = ed._hfEdit ? (ed.hfCurrentStyle() || {}) : (ed.currentStyle() || {})
  // 无选区时字符格式写入 typingStyle，工具栏状态要同步反映下一次输入的实际格式
  const st = ed._hfEdit || ed.hasSelection() ? baseSt : { ...baseSt, ...(ed.typingStyle || {}) }
  ui.bold = !!st.bold
  ui.italic = !!st.italic
  ui.underline = !!st.underline
  ui.strike = !!st.strike
  ui.vertAlign = st.vertAlign || null
  ui.fontName = st.font || null
  ui.fontSize = st.size || null
  ui.fontColor = st.color || null
  ui.hl = st.hl || null
  const curPara = M.findPara(ed.doc, ed.hasSelection() ? ed.sel.anchorPid : ed.caret.pid)?.para
  ui.heading = curPara ? (curPara.type || 'p') : 'p'
  ui.align = ed._hfEdit
    ? (() => {
        // 页眉/页脚编辑域：从光标所在 .hf-p 实时读取对齐，避免设置后勾选态滞后
        const box = ed._hfEdit.box
        const sel = window.getSelection()
        const node = sel && sel.anchorNode && box && box.contains(sel.anchorNode) ? sel.anchorNode : (box && box.firstElementChild)
        const el = node && node.nodeType === 1 ? node : (node && node.parentElement)
        const p = el && el.closest ? el.closest('.hf-p') : null
        const a = p && (p.style.textAlign || p.getAttribute('data-hfalign'))
        return a === 'center' || a === 'right' || a === 'justify' ? a : 'left'
      })()
    : (curPara && curPara.align ? curPara.align : 'left')
  ui.bullet = curPara ? (curPara.bullet || null) : null
  ui.numbering = curPara && curPara.numPr ? (curPara.numPr.style || null) : null
  ui.autoNumbering = ed.autoNumbering !== false
  if (ed._hfEdit) {
    // 页眉/页脚编辑态：工具栏行距显示 HF 配置值（原来读的是正文段落，永远不对）
    const h = ed.hfConfig(ed._hfEdit.kind)
    ui.lineSpacing = h.lineRule === 'exact' && h.linePitchPt
      ? 'exact:' + h.linePitchPt : 'auto:' + (h.lineSpacing || 1)
  } else {
    ui.lineSpacing = curPara
      ? (curPara.lineRule === 'exact' && curPara.linePitchPt ? 'exact:' + curPara.linePitchPt : 'auto:' + (curPara.lineSpacing || 1))
      : 'auto:1'
  }
  // 大纲：标题段落（同样只在文档变化时重建）
  if (!selectionOnly) {
    const items = []
    for (const b of ed.doc.body) {
      if (!M.isParaBlock(b) || !String(b.type).startsWith('heading')) continue
      const level = parseInt(String(b.type).slice(-1)) || 1
      items.push({ uid: b.uid, level, text: M.paraText(b) || '（空标题）' })
    }
    ui.outline = items
  }
  // 表格浮动菜单：光标在单元格内时显示，并附表格包围盒
  const tctx = ed.tableContext()
  ui.tableActive = !!tctx
  ui.tableAnchor = tctx ? ed.tableAnchor() : null
  const cr = ed.cellRange()
  ui.tableRangeLabel = cr ? `${cr.r1 - cr.r0 + 1}×${cr.c1 - cr.c0 + 1}` : ''
  // 图片编辑态
  ui.imgActive = !!ed.imgSel
  ui.imgAnchor = ed.imgSel ? ed.imgAnchor() : null
  ui.imgCrop = !!ed.imgCrop
  ui.imgWrap = ed.imgSel ? (ed.imgSel.run.wrap || 'inline') : null
  // 页面设置（当前节）
  const sec = ed.sectionOfCaret()
  ui.pageOrient = (sec.page && sec.page.orient) || 'portrait'
  ui.pageSizeName = (sec.page && sec.page.name) || 'A4'
  ui.pageLabel = `${ui.pageSizeName} · ${ui.pageOrient === 'landscape' ? '横向' : '纵向'}`
  ui.hfHeader = ed.hfConfig('header')
  ui.hfFooter = ed.hfConfig('footer')
}

// 滚动/缩放后重算表格菜单位置
function refreshTableAnchor() {
  if (!ed) return
  ui.tableAnchor = ui.tableActive ? ed.tableAnchor() : null
  ui.imgAnchor = ed.imgSel ? ed.imgAnchor() : null
}

function closeContextMenu() { ui.ctxMenu = null }

// ---------- 持久化 ----------
async function saveLocal(manual?: any) {
  if (!ed) return null
  const json = M.serialize(ed.doc)
  const t = new Date().toLocaleTimeString('zh-CN', { hour12: false })
  try {
    SAVE_KEY && lsSet(SAVE_KEY, json)
    ui.saveLabel = (manual ? '已保存 ' : '自动保存 ') + t
  } catch (e) {
    ui.saveLabel = '保存失败（容量超限）'
  }
  // 自动保存只写本地；只有手动保存按钮 / 实例 save() 才提交附件回调。
  if (!manual || !saveCallbackUrl) return null
  const seq = ++saveSequence
  const url = saveCallbackUrl
  emit('saveCallbackStart', { url, at: t })
  try {
    const blob = await buildDocxBlob(ed.doc)
    const result = await postDocxAttachment(url, blob, {
      fileName: (ui.title || ed.doc.title || 'document').replace(/[\\/:*?"<>|]/g, '_') + '.docx',
      title: ui.title || ed.doc.title || '',
      doc: json,
      fieldName: saveCallbackField,
      credentials: saveCallbackCredentials as any,
    })
    if (seq === saveSequence) ui.saveLabel = '已提交 ' + t
    emit('saveCallbackDone', { url, at: t, ...result })
    return result
  } catch (err) {
    if (seq === saveSequence) ui.saveLabel = '保存回调失败'
    emit('saveCallbackError', { url, at: t, error: err })
    reportError(err, 'saveCallback')
    return null
  }
}

// ---------- 命令分发（工具栏 / 快捷键统一入口） ----------
// 只读模式下仅放行查看/导航类命令，任何会改动文档的命令都被拒绝
const READONLY_CMDS = new Set([
  'save', 'export', 'import', 'find', 'outline', 'toggle-outline',
  'zoom-in', 'zoom-out', 'language', 'close-dialog', 'cancel-dialog',
  'page-scope', 'goto-page', 'toc-jump',
])
function runCmd(cmd, arg) {
  if (!ed) return
  if (ui.readOnly && !READONLY_CMDS.has(cmd)) return
  if (ui.ctxMenu) ui.ctxMenu = null
  // 页眉/页脚就地编辑态：工具栏的格式与对齐命令作用于编辑框，不误改正文
  if (ed._hfEdit) {
    if (cmd === 'undo' || cmd === 'redo') {
      ed.endHFInline(false);
      if (cmd === 'undo') ed.undo(); else { ed.relayout(); ed.redo(); }
      syncUi()
      return
    }
    if (['bold', 'italic', 'underline', 'strike', 'font', 'size', 'color', 'hl'].includes(cmd)) {
      ed.hfApplyStyle(cmd, arg)
      if (cmd === 'font' && arg) pushFontRecent(arg)
      syncUi()
      return
    }
    if (cmd === 'fontsize-inc' || cmd === 'fontsize-dec') {
      ed.applyFontSizeStep(cmd === 'fontsize-inc' ? 1 : -1)
      syncUi()
      return
    }
    if (cmd === 'clear-format') { ed.hfApplyStyle('clear'); syncUi(); return }
    if (cmd.indexOf('align-') === 0) {
      ed.hfSetAlign(cmd.slice(6))
      syncUi()
      ui.align = cmd.slice(6)  // 编辑域内选区可能落在非首个 .hf-p，直接以本次命令为准刷新按钮
      return
    }
    // 行间距：之前未转发、被裸 return 静默吞掉 → 页眉行距「无法设置」的直接原因
    if (cmd === 'lineSpacing') {
      const [mode, v] = String(arg).split(':')
      ed.hfSetLineSpacing(mode, parseFloat(v))
      syncUi()
      return
    }
    if (cmd === 'linespacing-dialog') {
      const hcfg = ed.hfConfig(ed._hfEdit.kind)
      ui.dialog = {
        kind: 'linespacing',
        value: String(hcfg.lineRule === 'exact' && hcfg.linePitchPt ? hcfg.linePitchPt : (hcfg.lineSpacing || 1)),
        extra: hcfg.lineRule === 'exact' ? 'exact' : 'multiple',
      }
      return
    }
    if (cmd === 'pagenum') { openPageNumDialog(ed._hfEdit.kind, ed._hfEdit.pageIdx); return }
    // 图片命令（含插入图片）：页眉图片复用正文的浮动工具条与拖动/裁剪/缩放逻辑，
    // 放行到下方 switch 统一处理；ed.imgSel 带 hf 标记，由引擎分流到页眉 run
    if (cmd === 'image' || cmd.indexOf('img-') === 0) { /* fall through */ }
    else return
  }
  switch (cmd) {
    case 'undo': ed.undo(); break
    case 'redo': ed.relayout(); ed.redo(); break
    case 'bold':
    case 'italic':
    case 'underline':
    case 'strike':
      ed.toggleStyle(cmd); break
    // 上标/下标：内核已有 vertAlign 全链路，这里按当前状态 toggle 并同步按钮
    case 'superscript':
    case 'subscript': {
      const va = cmd === 'superscript' ? 'super' : 'sub'
      ed.setStyleProp('vertAlign', ui.vertAlign === va ? null : va)
      syncUi()
      break
    }
    case 'align-left': ed.setParaProp('align', 'left'); break
    case 'align-center': ed.setParaProp('align', 'center'); break
    case 'align-right': ed.setParaProp('align', 'right'); break
    case 'align-justify': ed.setParaProp('align', 'justify'); break
    case 'indent-inc': ed.adjustIndent(1); break   // 增加缩进（可连点累积）
    case 'indent-dec': ed.adjustIndent(-1); break  // 减少缩进（可连点累积，到 0 为止）
    case 'bullet': {
      // 与 kdocs 一致：带参选预设；不带参按当前状态切换「无 / 默认实心圆」
      const val = arg !== undefined ? (arg || null) : (ui.bullet ? null : 'disc')
      ed.setBullet(val)
      syncUi()
      break
    }
    case 'numbering': {
      // 与 kdocs 一致：带参选预设；不带参切换「无 / 默认编号」
      const val = arg !== undefined ? (arg || null) : (ui.numbering ? null : DEFAULT_NUMBERING)
      ed.setNumbering(val)
      syncUi()
      break
    }
    case 'auto-numbering': ed.setAutoNumbering(!!arg); syncUi(); break
    case 'format-painter': {
      // 已激活时再次点击 = 退出（kdocs：Esc 或再点按钮退出）
      if (ed._formatPainter) ed.exitFormatPainter()
      else ed.startFormatPainter(!!(arg && arg.continuous))
      syncUi()
      break
    }
    case 'clear-format': ed.clearFormat(); syncUi(); break  // 所选内容恢复纯文本
    case 'image': emit('open-image-picker'); break
    case 'table': ui.dialog = { kind: 'table', value: '3', extra: '3' }; break
    // 表格操作（浮动菜单）
    case 'table-row-above': ed.insertTableRow('above'); break
    case 'table-row-below': ed.insertTableRow('below'); break
    case 'table-col-left': ed.insertTableCol('left'); break
    case 'table-col-right': ed.insertTableCol('right'); break
    case 'table-del-row': ed.deleteTableRow(); break
    case 'table-del-col': ed.deleteTableCol(); break
    case 'table-merge': ed.mergeCells(); break
    case 'table-split':
      ui.dialog = { kind: 'splitcell', value: '2', extra: '2' }
      break
    case 'table-del': ed.deleteTable(); break
    case 'table-align': ed.setCellAlign(arg || 'left'); break
    case 'table-valign': ed.setCellAlign(null, arg || null); break
    case 'table-shade': ed.setCellShade(arg); break
    case 'table-distribute': ed.distributeColumns(); break
    case 'table-fit': ed.fitTableToPage(); break
    case 'table-select-row': ed.selectTableRow(); break
    case 'table-select-col': ed.selectTableColumn(); break
    case 'table-select-all': ed.selectTable(); break
    case 'table-clear-sel': ed.clearCellSel(); break
    // 图片编辑态
    case 'img-replace': emit('open-image-replace'); break
    case 'img-rotate': ed.imgRotate(); break
    case 'img-delete': ed.imgDelete(); break
    case 'img-size': {
      const a = ed.imgAnchor()
      if (a) ui.dialog = { kind: 'imgsize', value: String(a.w), extra: String(a.h) }
      break
    }
    case 'img-align': ed.imgAlign(arg || 'center'); break
    case 'img-wrap': ed.imgSetWrap(arg || 'inline'); break
    case 'img-compress': ed.imgCompress(); break
    case 'img-crop-start': ed.imgCropStart(); break
    case 'img-crop-apply': ed.imgCropApply(); break
    case 'img-crop-cancel': ed.imgCropCancel(); break
    case 'pagebreak': ed.insertPageBreak(); break
    case 'header': {
      const cur = ed.doc.header.show ? M.paraText({ runs: ed.doc.header.runs }) : ''
      ui.dialog = { kind: 'header', value: cur }
      break
    }
    case 'footer': {
      const cur = ed.doc.footer.show ? M.paraText({ runs: ed.doc.footer.runs }) : ''
      ui.dialog = { kind: 'footer', value: cur }
      break
    }
    case 'font': {
      ed.setStyleProp('font', arg || null)
      if (arg) pushFontRecent(arg)
      break
    }
    case 'size': if (parseFloat(arg)) ed.setStyleProp('size', parseFloat(arg)); break
    case 'fontsize-inc': ed.applyFontSizeStep(1); syncUi(); break
    case 'fontsize-dec': ed.applyFontSizeStep(-1); syncUi(); break
    case 'color': ed.setStyleProp('color', arg); break
    case 'hl': ed.setStyleProp('hl', arg || null); break
    case 'paraType': {
      if (arg === 'p') {
        // 设为正文：清理所有字符样式，恢复默认文字外观（kdocs 行为）
        ed.clearCharStyles()
        ed.setParaProp('align', 'left')
      }
      ed.setParaProp('type', arg)
      applyHeadingPreset(arg)
      break
    }
    case 'insert-table': {
      const [r, c] = String(arg).split(',').map(n => parseInt(n))
      if (r > 0 && c > 0 && r < 50 && c < 20) ed.insertTable(r, c)
      break
    }
    case 'sectbreak': ed.insertSectionBreak(); break
    case 'page-orient': {
      const orient = arg === 'landscape' ? 'landscape' : 'portrait'
      applyPageGeometry(ui.pageSizeName, orient)
      break
    }
    case 'page-size': {
      if (M.PAGE_PRESETS[arg]) applyPageGeometry(arg, ui.pageOrient)
      break
    }
    case 'page-scope': ui.pageScope = arg === 'all' ? 'all' : 'section'; break
    case 'hf-header': ed.hfBeginFromToolbar('header'); break
    case 'hf-footer': ed.hfBeginFromToolbar('footer'); break
    case 'pagenum': openPageNumDialog('footer', null); break   // 非编辑态：大菜单栏入口
    case 'linespacing-dialog': ui.dialog = { kind: 'linespacing', value: '1.5', extra: 'multiple' }; break
    case 'lineSpacing': {
      // arg 格式: 'auto:1.5' | 'exact:28'
      const [mode, v] = String(arg).split(':')
      setLineSpacing(mode, parseFloat(v))
      break
    }
    case 'find': openFind('find'); break
    case 'replace': openFind('replace'); break
    case 'toggle-outline': ui.outlineOpen = !ui.outlineOpen; break
    case 'zoom-in': ed.setZoom(ed.zoom + 0.1); break
    case 'zoom-out': ed.setZoom(ed.zoom - 0.1); break
    case 'export': exportDocx(ed.doc).catch(err => reportError(err, 'exportDocx')); break
    case 'import': emit('open-docx-picker'); break
    case 'save': saveLocal(true); break
  }
}

// 纸张 = 预设尺寸 + 方向；宽高按方向归一（宽 > 高 = 横向）
function applyPageGeometry(name, orient) {
  if (!ed) return
  const preset = M.PAGE_PRESETS[name] || M.PAGE_PRESETS.A4
  const shortSide = Math.min(preset.w, preset.h)
  const longSide = Math.max(preset.w, preset.h)
  const landscape = orient === 'landscape'
  ed.setPageSetup({
    page: { name: (preset as any).name, w: landscape ? longSide : shortSide, h: landscape ? shortSide : longSide, orient: landscape ? 'landscape' : 'portrait' },
  }, ui.pageScope)
}

// ---------- kdocs 风格「页码设置」面板 ----------
// 由浮动条「页码设置」或工具栏 pagenum 命令打开；保持编辑域（弹窗属编辑态内 UI）。
function openPageNumDialog(kind = 'footer', pageIdx = null) {
  if (!ed) return
  // 页码写入「当前编辑的页眉/页脚」：kdocs 页码预设分「页眉左/中/右」与「页脚左/中/右」
  // 两套（insertPageNumber 的 isInHeader 决定插到哪），从页眉浮动条打开就设置页眉页码，
  // 从页脚打开就设置页脚页码；不在编辑态时默认页脚（文档常规页码位置）。
  const target = ed._hfEdit ? ed._hfEdit.kind : (kind === 'header' ? 'header' : 'footer')
  const cfg = ed.hfConfig(target)
  ui.dialog = {
    kind: 'pagenum',
    target,
    pageIdx,
    cfg: {
      // 页码设置面板的语义是「设置即显示」：即使文档原本未启用旧式页码，
      // 打开面板也应默认勾选，确认后页码可见；用户仍可主动取消勾选关闭。
      enabled: true,
      pageNumStyle: cfg.pageNumStyle || 'decimal',
      pageNumPos: cfg.pageNumPos || (cfg.align === 'left' || cfg.align === 'right' ? cfg.align : 'center'),
      pageNumScope: cfg.pageNumScope || 'all',
      pageNumStart: cfg.pageNumStart || 1,
      differentFirst: !!cfg.differentFirst,
      differentOddEven: !!cfg.differentOddEven,
    },
  }
}

// 对话框确认 → 落到引擎
function confirmDialog() {
  const d = ui.dialog
  if (!d) return
  if (d.kind === 'table') {
    const r = parseInt(d.value || '0'), c = parseInt(d.extra || '0')
    if (r > 0 && c > 0 && r < 50 && c < 20) ed.insertTable(r, c)
  } else if (d.kind === 'splitcell') {
    const r = parseInt(d.value || '0'), c = parseInt(d.extra || '0')
    if (r > 0 && c > 0 && r <= 9 && c <= 9) ed.splitCellInto(r, c)
  } else if (d.kind === 'imgsize') {
    const w = parseInt(d.value || '0'), h = parseInt(d.extra || '0')
    if (w > 0 && h > 0) ed.imgSetSize(w, h)
  } else if (d.kind === 'linespacing') {
    const v = parseFloat(d.value)
    if (v > 0) {
      // 页眉/页脚编辑态：行距落到 HF 配置，不要误改正文段落
      if (ed._hfEdit) ed.hfSetLineSpacing(d.extra === 'exact' ? 'exact' : 'auto', v)
      else setLineSpacing(d.extra === 'exact' ? 'exact' : 'auto', v)
    }
  } else if (d.kind === 'pagenum') {
    const c = d.cfg || {}
    const kind = d.target || 'footer'
    const hfSt = ed._hfEdit ? { kind: ed._hfEdit.kind, pageIdx: ed._hfEdit.pageIdx } : null
    if (hfSt) ed.endHFInline(false)     // setHFConfig 会 relayout；先收尾避免编辑框被销毁后状态残留
    const pos = c.pageNumPos || 'center'
    // 位置只作用于页码本身（pageNumPos → 渲染时算 x 锚点），不改页眉/页脚文字的对齐，
    // 否则设置「页眉右侧」会把已有页眉文字一起右对齐（内容跳位）
    ed.setHFConfig(kind, {
      show: true,
      pageNum: c.enabled !== false,
      pageNumStyle: c.pageNumStyle || 'decimal',
      pageNumPos: pos,
      pageNumScope: c.pageNumScope || 'all',
      pageNumStart: Math.max(1, parseInt(c.pageNumStart, 10) || 1),
      pageNumStartPage: c.pageNumScope === 'fromHere' && d.pageIdx != null ? d.pageIdx + 1 : 1,
      differentFirst: !!c.differentFirst,
      differentOddEven: !!c.differentOddEven,
    })
    // 设置完成后回到编辑域（kdocs：页码面板不打断页眉编辑）
    if (hfSt) ed.beginHFInline(hfSt.kind, hfSt.pageIdx)
  }
  ui.dialog = null
}

function cancelDialog() {
  ui.dialog = null
}

// ---------- 标题样式预设（kdocs：套标题同时套字号/加粗/对齐） ----------
const HEADING_PRESET = {
  heading1: { size: 16, align: 'center' },
  heading2: { size: 14, align: 'left' },
  heading3: { size: 13, align: 'left' },
  heading4: { size: 12, align: 'left' },
  heading5: { size: 12, align: 'left' },
}
function applyHeadingPreset(t) {
  if (!ed) return
  if (t.startsWith('heading')) {
    const p = HEADING_PRESET[t] || HEADING_PRESET.heading3
    ed.setStyleProp('size', p.size)
    ed.setStyleProp('bold', true)
    ed.setParaProp('align', p.align)
  } else {
    ed.setStyleProp('bold', false)
    ed.setParaProp('align', 'left')
  }
}

// ---------- 字体最近使用 ----------
const FONT_RECENT_KEY = 'kweb-font-recents'
function pushFontRecent(css) {
  try {
    let list = JSON.parse(localStorage.getItem(FONT_RECENT_KEY) || '[]')
    list = [css, ...list.filter(x => x !== css)].slice(0, 5)
    localStorage.setItem(FONT_RECENT_KEY, JSON.stringify(list))
  } catch (e) { /* ignore */ }
}
function getFontRecents() {
  try { return JSON.parse(localStorage.getItem(FONT_RECENT_KEY) || '[]') } catch (e) { return [] }
}

// ---------- docx 导入 / 插入图片 ----------
async function importDocxFile(file, opts: any = {}) {
  ui.importing = true
  ui.importText = '正在读取文档…'
  emit('importStart', { name: file.name || 'document.docx', url: opts.url || null })
  // 先让加载动画完成一次绘制，再进入耗时的解析（大文件同步解析会阻塞主线程）
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  try {
    const imported = await importDocx(file, (stage) => {
      ui.importText = stage
      emit('importProgress', { phase: 'read', text: stage })
    })
    ed.loadDoc(imported)
    ui.title = imported.title || opts.fallbackTitle || '导入文档'
    ed.doc.title = ui.title
    // 导入新文档后回到最顶端，避免停留在旧文档的滚动位置
    const viewport = getViewport()
    if (viewport) viewport.scrollTop = 0
    saveLocal()
    ui.saveLabel = '导入成功'
    emit('importDone', { doc: M.serialize(ed.doc), url: opts.url || null })
    return M.serialize(ed.doc)
  } catch (err) {
    emit('importError', { error: err, url: opts.url || null })
    throw err
  } finally {
    ui.importing = false
    ui.importText = ''
  }
}

// 从完整 URL 打开 docx：下载 → 走与本地导入一致的进度/事件链路。
async function openDocFromUrl(url: string) {
  if (!ed) return null
  if (!url || typeof url !== 'string') {
    reportError(new Error('documentUrl 不能为空'), 'openDocFromUrl')
    return null
  }
  ui.importing = true
  ui.importText = '正在下载文档…'
  let downloaded = false
  try {
    const { file, fileName } = await fetchDocxFile(url, { credentials: documentUrlCredentials as any })
    downloaded = true
    return await importDocxFile(file, { url, fallbackTitle: fileName.replace(/\.docx$/i, '') })
  } catch (err) {
    ui.importing = false
    ui.importText = ''
    // 解析失败已由 importDocxFile 发过 importError，这里只补下载阶段错误。
    if (!downloaded) emit('importError', { error: err, url })
    reportError(err, 'openDocFromUrl')
    return null
  }
}

function insertImageFile(file) {
  const reader = new FileReader()
  reader.onload = () => {
    const img = new Image()
    img.onload = () => {
      // 页眉/页脚编辑态：图片进 HF 浮动 run，不落正文、也不退出编辑域
      if (ed._hfEdit && typeof ed.hfInsertImage === 'function') {
        ed.hfInsertImage(reader.result, img.naturalWidth, img.naturalHeight)
      } else {
        ed.insertImage(reader.result, img.naturalWidth, img.naturalHeight)
      }
    }
    img.src = String(reader.result)
  }
  reader.readAsDataURL(file)
}

// 更换选中图片（保持原显示宽，高度按新图比例换算，选区跟随）
function replaceImageFile(file) {
  const e = getEditor()
  if (!e || !e.imgSel) return
  const reader = new FileReader()
  reader.onload = () => {
    const img = new Image()
    img.onload = () => e.imgReplaceSrc(reader.result, img.naturalWidth, img.naturalHeight)
    img.src = String(reader.result)
  }
  reader.readAsDataURL(file)
}

// ---------- 大纲跳转 ----------
function jumpToHeading(uid) {
  if (!ed || !ed.layout) return
  const viewport = getViewport()
  ed.layout.pages.forEach((pg, pi) => {
    for (const it of pg.body) {
      if (it.kind === 'line' && it.para && it.para.uid === uid) {
        ed.setSel({ pid: uid, off: 0 }, { pid: uid, off: 0 })
        ed.relayout()
        if (viewport) {
          const pageEl = ed.renderer && ed.renderer.pageEls && ed.renderer.pageEls[pi]
          const vr = viewport.getBoundingClientRect()
          const pageTop = pageEl
            ? pageEl.getBoundingClientRect().top - vr.top + viewport.scrollTop
            : pi * (pg.h || 1123 + 16)
          // 目标段落落在可视区域上方约 80px 处，便于从标题开始往下阅读
          const targetTop = pageTop + (it.y || 0) * (ed.zoom || 1)
          viewport.scrollTop = Math.max(0, targetTop - 80)
        }
        return
      }
    }
  })
}

// ---------- 查找替换（kdocs 风格面板） ----------
function openFind(tab = 'find') {
  if (!ed) return
  ui.findOpen = true
  ui.findTab = tab === 'replace' ? 'replace' : 'find'
  // kdocs：打开面板时若正文有选区，把选区文字带入查找框
  if (!ui.findQuery && ed.hasSelection()) {
    const text = ed.selectionPieces().map(p => M.paraText(p.para).slice(p.start, p.end)).join('').trim()
    if (text) ui.findQuery = text.slice(0, 120)
  }
  if (ui.findQuery) runFind()
}

function closeFind() {
  ui.findOpen = false
  if (ed) { ed.findHighlights = null; ed.relayout() }
}

function setFindTab(tab) { ui.findTab = tab === 'replace' ? 'replace' : 'find' }
function setFindOption(key, value) { ui.findOptions[key] = !!value; runFind({ keepIndex: true }) }
function setFindMode(mode) { ui.findMode = mode === 'fuzzy' ? 'fuzzy' : 'exact'; runFind({ keepIndex: true }) }

function runFind(opts: any = {}) {
  if (!ed) return
  const matches = findAll(ed.doc, ui.findQuery, ui.findOptions, ui.findMode as any)
  ui.findMatches = matches
  ed.findHighlights = matches
  if (matches.length) {
    let idx = opts.keepIndex ? ui.findIndex : 0
    if (idx < 0 || idx >= matches.length) idx = 0
    ui.findIndex = idx
    ed.relayout()
    if (opts.jump !== false) gotoMatch(idx)
  } else {
    ui.findIndex = -1
    ed.relayout()
  }
}

function gotoMatch(i) {
  if (!ed || !ui.findMatches.length) return
  const n = ui.findMatches.length
  ui.findIndex = ((i % n) + n) % n
  const m = ui.findMatches[ui.findIndex]
  ed.setSel({ pid: m.pid, off: m.start }, { pid: m.pid, off: m.end })
  ed.relayout()
  scrollToPara(m.pid)
}

function nextMatch(delta) { if (ui.findMatches.length) gotoMatch(ui.findIndex + delta) }

// 滚动到命中段落（与大纲跳转同口径：按各页真实高度累加）
function scrollToPara(pid) {
  const vp = getViewport()
  if (!vp || !ed || !ed.layout) return
  for (let i = 0; i < ed.layout.pages.length; i++) {
    const pg = ed.layout.pages[i]
    for (const it of pg.body) {
      if ((it.kind === 'line' || it.kind === 'tableline') && it.para && it.para.uid === pid) {
        let top = 24
        for (let k = 0; k < i; k++) top += (ed.layout.pages[k].h || 1123) + 16
        vp.scrollTop = Math.max(0, top + (it.y || 0) - vp.clientHeight * 0.35)
        return
      }
    }
  }
}

function replaceOne(m?: any, noUndo?: any) {
  const found = M.findPara(ed.doc, m.pid)
  if (!found) return false
  const para = found.para
  const raw = M.paraText(para)
  if (m.start < 0 || m.end > raw.length) return false
  // 继承命中首字符的样式（与 Word/kdocs 替换行为一致）
  let off = 0, style = null
  for (const r of para.runs) {
    const rl = r.t === 'text' ? r.text.length : 1
    if (off <= m.start && m.start < off + rl) {
      style = { ...r }
      delete style.t; delete style.text
      break
    }
    off += rl
  }
  if (!noUndo) ed.pushUndo(ed.snapshotOp('替换'))
  ed.deleteInPara(para, m.start, m.end)
  ed.insertTextAt({ pid: m.pid, off: m.start }, ui.findReplace, style)
  return true
}

function replaceCurrent() {
  if (!ed || ui.findIndex < 0 || !ui.findMatches[ui.findIndex]) return
  replaceOne(ui.findMatches[ui.findIndex])
  ed.flatCache = null
  ed.autoSave()
  runFind({ keepIndex: true, jump: false })
}

function replaceAll() {
  if (!ed || !ui.findMatches.length) return
  ed.pushUndo(ed.snapshotOp('全部替换'))
  // 从后往前替换，保证同段内后续命中的偏移不失效
  for (let i = ui.findMatches.length - 1; i >= 0; i--) replaceOne(ui.findMatches[i], true)
  ed.flatCache = null
  ed.autoSave()
  runFind({ jump: false })
  if (ui.findMatches.length) gotoMatch(0)
}

// ---------- 标题 ----------
function setTitle(t) {
  if (!ed) return
  ed.doc.title = t || '未命名文档'
  ui.title = ed.doc.title
  saveLocal()
}

// ---------- 行距设置 ----------
// spec: { mode: 'auto', value: 1.5 } 或 { mode: 'exact', value: 28 }（磅）
function setLineSpacing(mode, value) {
  if (!ed) return
  const apply = (para) => {
    if (mode === 'exact') {
      para.lineRule = 'exact'
      para.linePitchPt = value
    } else {
      // 仅设倍数，不标 lineRule='auto'（该标记保留给 docx 导入的紧凑基准行距）
      delete para.lineRule
      para.lineSpacing = value
      delete para.linePitchPt
    }
  }
  ed.pushUndo(ed.snapshotOp('行距'))
  if (ed.hasSelection()) {
    for (const p of ed.selectionPieces()) apply(p.para)
  } else {
    const para = M.findPara(ed.doc, ed.caret.pid)?.para
    if (para) apply(para)
  }
  ed.flatCache = null
  ed.relayout()
  ed.autoSave()
}

// ---------- 简易事件总线（composable 内部跨层通知） ----------
const listeners = {}
function emit(name?: any, arg?: any) {
  (listeners[name] || []).forEach(fn => fn(arg))
}
function on(name, fn) {
  (listeners[name] = listeners[name] || []).push(fn)
}
function off(name, fn) {
  listeners[name] = (listeners[name] || []).filter(f => f !== fn)
}


  // ---- i18n (DOM 翻译兼容层) ----
  const locale = ref(opts.language)

const ZH_EN = {
  // 标题栏
  '保存': 'Save',
  '导入 docx': 'Import docx',
  '导出 docx': 'Export docx',
  '保存到浏览器本地': 'Save to this browser',
  '导入 .docx': 'Import .docx',
  '导出为 .docx': 'Export as .docx',
  '导入失败: ': 'Import failed: ',
  '导出失败: ': 'Export failed: ',
  '未命名文档': 'Untitled document',
  '导入文档': 'Imported document',
  '只读': 'Read only',
  '语言': 'Language',
  '正在读取文档…': 'Reading document…',
  '正在解析文档结构…': 'Parsing document structure…',
  '正在处理图片资源…': 'Processing images…',
  '正在解析样式…': 'Parsing styles…',
  '正在排版…': 'Laying out pages…',
  '正在导入文档…': 'Importing document…',
  '加载中': 'Loading',

  // 工具栏通用
  '撤销 (Ctrl+Z)': 'Undo (Ctrl+Z)',
  '重做 (Ctrl+Y)': 'Redo (Ctrl+Y)',
  '格式刷': 'Format painter',
  '格式刷(双击可连续使用，按【Esc】键退出)': 'Format painter (double-click for continuous use, Esc to exit)',
  '清除格式': 'Clear formatting',
  '清除格式(清除所选内容的所有格式，只留下纯文本)': 'Clear formatting (remove all formatting, keep plain text)',
  '加粗 (Ctrl+B)': 'Bold (Ctrl+B)',
  '斜体 (Ctrl+I)': 'Italic (Ctrl+I)',
  '下划线 (Ctrl+U)': 'Underline (Ctrl+U)',
  '删除线': 'Strikethrough',
  '更多功能': 'More',
  '字体': 'Font',
  '字号': 'Font size',
  '增大字号': 'Increase font size',
  '减小字号': 'Decrease font size',
  '突出显示': 'Highlight',
  '字体颜色': 'Font color',
  '段落样式': 'Paragraph style',
  '项目符号（点图标切换，点箭头选样式）': 'Bullets (click icon to toggle, arrow to choose style)',
  '编号（点图标切换，点箭头选样式）': 'Numbering (click icon to toggle, arrow to choose style)',
  '行间距': 'Line spacing',
  '对齐方式': 'Alignment',
  '增加缩进': 'Increase indent',
  '减少缩进': 'Decrease indent',
  '插入图片': 'Insert image',
  '插入表格': 'Insert table',
  '查找替换': 'Find and replace',
  '页面设置': 'Page setup',
  '查找': 'Find',
  '替换': 'Replace',
  '搜索': 'Search',
  '最近使用': 'Recently used',
  '无匹配字体': 'No matching font',
  '正文': 'Normal text',
  '标题 1': 'Heading 1',
  '标题 2': 'Heading 2',
  '标题 3': 'Heading 3',
  '标题 4': 'Heading 4',
  '标题 5': 'Heading 5',

  // 下拉面板 / 页面设置
  '单倍行距': 'Single',
  '1.5 倍行距': '1.5 lines',
  '2 倍行距': 'Double',
  '固定值': 'Exactly',
  '多倍行距': 'Multiple',
  '左对齐': 'Align left',
  '居中对齐': 'Align center',
  '右对齐': 'Align right',
  '两端对齐': 'Justify',
  '纸张': 'Paper',
  '方向': 'Orientation',
  '纵向': 'Portrait',
  '横向': 'Landscape',
  '页边距': 'Margins',
  '应用于': 'Apply to',
  '当前节': 'This section',
  '整篇文档': 'Whole document',
  '确定': 'OK',
  '取消': 'Cancel',
  '关闭': 'Close',
  '插入': 'Insert',
  '删除': 'Delete',
  '选择': 'Select',

  // 状态栏 / 大纲
  '大纲面板': 'Outline panel',
  '关闭大纲': 'Close outline',
  '大纲': 'Outline',
  '页面': 'Page',
  '字数': 'Words',
  '已选 ': 'Selected ',
  ' 字符': ' characters',
  '自动保存 ': 'Autosaved ',
  '已保存 ': 'Saved ',
  '保存失败（容量超限）': 'Save failed (storage full)',
  '文档中还没有标题。': 'This document has no headings yet.',
  '选中段落设为"标题 1/2/3"后自动加入大纲。': 'Set a paragraph to Heading 1/2/3 to add it to the outline.',

  // 浮动菜单 / 右键菜单
  '平均分布列宽': 'Distribute columns evenly',
  '表格宽度适应版心': 'Fit table to page width',
  '拖拽列线可调列宽（双击自适应）': 'Drag column border to resize (double-click to auto-fit)',
  '选择整行': 'Select row',
  '选择整列': 'Select column',
  '选择整个表格': 'Select table',
  '取消选择（Esc）': 'Clear selection (Esc)',
  '上方插入行': 'Insert row above',
  '下方插入行': 'Insert row below',
  '左侧插入列': 'Insert column left',
  '右侧插入列': 'Insert column right',
  '合并选中单元格': 'Merge cells',
  '拆分单元格': 'Split cell',
  '删除行': 'Delete row',
  '删除列': 'Delete column',
  '删除表格': 'Delete table',
  '单元格底纹': 'Cell shading',
  '无填充': 'No fill',
  '单元格对齐': 'Cell alignment',
  '左上': 'Top left', '居中上': 'Top center', '右上': 'Top right',
  '左中': 'Middle left', '居中': 'Middle center', '右中': 'Middle right',
  '左下': 'Bottom left', '居中下': 'Bottom center', '右下': 'Bottom right',
  '图片': 'Image',
  '分页符': 'Page break',
  '替换图片': 'Replace image',
  '裁剪图片': 'Crop image',
  '取消裁剪': 'Exit crop',
  '左环绕': 'Square left', '右环绕': 'Square right',
  '嵌入型': 'In line with text', '上下型': 'Top and bottom',
  '衬于文字下方': 'Behind text', '浮于文字上方': 'In front of text',

  // 查找替换
  '请输入查找内容': 'Enter text to find',
  '请输入替换内容': 'Enter replacement',
  '查找下一个': 'Find next',
  '全部替换': 'Replace all',
  '区分大小写': 'Match case',
  '全字匹配': 'Whole word',
  '没有找到匹配项': 'No matches found',

  // 对话框
  '行号': 'Rows',
  '列号': 'Columns',
  '宽度': 'Width',
  '高度': 'Height',
  '页眉': 'Header',
  '页脚': 'Footer',
  '页码': 'Page number',
  '线型': 'Line style',
  '线色': 'Line color',
  '完成': 'Done',
}

// 原值缓存：切回中文时逐项还原，避免破坏 Vue 模板的下一次渲染
const originals = new WeakMap()
const translatedTexts = new WeakMap()
let applying = false
let observer = null

function translateText(text) {
  if (!text) return text
  const s = String(text)
  if (locale.value === 'zh-CN') return null
  if (Object.prototype.hasOwnProperty.call(ZH_EN, s.trim())) {
    const lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0]
    return lead + ZH_EN[s.trim()] + tail
  }
  // 动态文案（如「增大字号(⌘])」「导入失败: xxx」）：翻译最长前缀，保留后缀
  let hit = ''
  for (const k of Object.keys(ZH_EN)) {
    if (s.startsWith(k) && k.length > hit.length) hit = k
  }
  if (hit) return ZH_EN[hit] + s.slice(hit.length)
  return null
}

function shouldSkip(el) {
  if (!el || el.nodeType !== 1) return false
  if (el.closest('#viewport') || el.closest('.ime') || el.closest('script,style')) return true
  return !!el.hasAttribute('data-i18n-skip')
}

function remember(el, key, value) {
  let m = originals.get(el)
  if (!m) { m = new Map(); originals.set(el, m) }
  if (!m.has(key)) m.set(key, value)
}
function restore(el, key) {
  const m = originals.get(el)
  return m && m.has(key) ? m.get(key) : null
}
function markTranslated(el, text) {
  let s = translatedTexts.get(el)
  if (!s) { s = new Set(); translatedTexts.set(el, s) }
  s.add(text)
}
function isTranslated(el, text) {
  const s = translatedTexts.get(el)
  return !!(s && s.has(text))
}

function applyNode(node) {
  if (!node || shouldSkip(node)) return
  for (const attr of ['title', 'placeholder', 'aria-label']) {
    if (!node.hasAttribute(attr)) continue
    const cur = node.getAttribute(attr)
    if (locale.value === 'zh-CN') {
      const orig = restore(node, '@' + attr)
      if (orig !== null) node.setAttribute(attr, orig)
      continue
    }
    const next = translateText(cur)
    if (next !== null && next !== cur) { remember(node, '@' + attr, cur); node.setAttribute(attr, next) }
  }
  for (const child of [...node.childNodes]) {
    if (child.nodeType !== 3 || !child.nodeValue || !child.nodeValue.trim()) continue
    if (locale.value === 'zh-CN') {
      const orig = restore(node, child.nodeValue)
      if (orig !== null && child.nodeValue !== orig) child.nodeValue = orig
      continue
    }
    // 已翻译过的节点不再当作新原文重复处理
    if (isTranslated(node, child.nodeValue)) continue
    const next = translateText(child.nodeValue)
    if (next !== null && next !== child.nodeValue) {
      remember(node, next, child.nodeValue)
      markTranslated(node, next)
      child.nodeValue = next
    }
  }
}

function applyI18n(root = document.body) {
  if (!opts.domI18n || !root || applying) return
  applying = true
  try {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
      acceptNode(node) { return shouldSkip(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT }
    })
    applyNode(root)
    let n = walker.nextNode()
    while (n) { applyNode(n); n = walker.nextNode() }
  } finally { applying = false }
}

// 监听 UI 动态节点（下拉面板、对话框、加载层），新元素出现后补翻译
function startI18nObserver() {
  if (observer || typeof MutationObserver === 'undefined') return
  let scheduled = false
  observer = new MutationObserver(() => {
    if (applying || scheduled) return
    scheduled = true
    requestAnimationFrame(() => { scheduled = false; applyI18n() })
  })
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label'] })
}

function stopI18nObserver() {
  if (!observer) return
  observer.disconnect()
  observer = null
}

function setLocale(lang) {
  const next = lang === 'en-US' || lang === 'en' ? 'en-US' : 'zh-CN'
  if (locale.value === next) return
  locale.value = next
  try { opts.localeKey && lsSet(opts.localeKey, next) } catch (e) { /* ignore */ }
  applyI18n()
}

function initLocale(saved) {
  // 浏览器本地记忆优先于 config.language：刷新后保持用户上次选择的语言。
  // 仅在配置了 localeKey 时读取（库默认不写 localStorage，由 demo 显式开启）。
  let v = null
  try { if (opts.localeKey) v = lsGet(opts.localeKey) } catch (e) { /* ignore */ }
  if (!v) v = saved
  locale.value = v === 'en-US' || v === 'en' ? 'en-US' : 'zh-CN'
  ui.language = locale.value
}


  // ---- config (菜单配置) ----
  const CONFIG_URL = opts.configUrl

  // 标题前缀 → 菜单 ID；长前缀优先，兼容自定义快捷键文案
const TITLE_MENU = [
  ['保存到浏览器本地', 'save'], ['导入 .docx', 'import'], ['导出为 .docx', 'export'],
  ['撤销', 'undo'], ['重做', 'redo'],
  ['格式刷', 'format-painter'], ['清除格式', 'clear-format'],
  ['增大字号', 'fontsize-inc'], ['减小字号', 'fontsize-dec'],
  ['加粗', 'bold'], ['斜体', 'italic'], ['下划线', 'underline'], ['删除线', 'strike'],
  ['突出显示', 'highlight'], ['字体颜色', 'color'], ['段落样式', 'heading'],
  ['项目符号', 'bullet'], ['编号', 'numbering'], ['行间距', 'spacing'], ['对齐方式', 'align'],
  ['增加缩进', 'indent-inc'], ['减少缩进', 'indent-dec'],
  ['插入图片', 'image'], ['插入表格', 'table'], ['查找替换', 'find'], ['页面设置', 'pagesetup'],
  ['大纲面板', 'outline'], ['缩小', 'zoom-out'], ['放大', 'zoom-in'],
  ['更多功能', 'more'], ['字体', 'font'], ['字号', 'size'],
  ['导入 docx', 'import'], ['导出 docx', 'export'], ['保存', 'save'],
  // 英文界面下的兜底映射
  ['Save to this browser', 'save'], ['Import .docx', 'import'], ['Export as .docx', 'export'],
  ['Bold (', 'bold'], ['Italic (', 'italic'], ['Underline (', 'underline'], ['Strikethrough', 'strike'],
  ['Clear formatting', 'clear-format'], ['Format painter', 'format-painter'],
  ['Increase font size', 'fontsize-inc'], ['Decrease font size', 'fontsize-dec'],
  ['Outline panel', 'outline'], ['Zoom in', 'zoom-in'], ['Zoom out', 'zoom-out'],
].sort((a, b) => b[0].length - a[0].length)

// 只读模式仍允许的命令（查看、导航、导入导出、语言切换）
const READONLY_ALLOW = new Set([
  'save', 'export', 'import', 'find', 'outline', 'toggle-outline',
  'zoom-in', 'zoom-out', 'language', 'close-dialog', 'cancel-dialog',
  'page-scope', 'goto-page', 'toc-jump',
])

const appConfig = {
  language: 'zh-CN',
  readOnly: false,
  menus: {},
}

function menuIdOf(el) {
  if (!el) return ''
  if (el.dataset && el.dataset.menu) return el.dataset.menu
  if (el.dataset && el.dataset.menuId) return el.dataset.menuId
  const title = el.getAttribute && (el.getAttribute('title') || el.getAttribute('aria-label') || '')
  for (const [prefix, id] of TITLE_MENU) if (title.startsWith(prefix)) return id
  return ''
}

function isMenuVisible(id) {
  const r = appConfig.menus[id]
  return !r || r.visible !== false
}
function isMenuEnabled(id) {
  const r = appConfig.menus[id]
  if (r && r.enabled === false) return false
  if (ui.readOnly && id && !READONLY_ALLOW.has(id)) return false
  return true
}
function isCommandAllowed(cmd) {
  return !ui.readOnly || READONLY_ALLOW.has(cmd)
}

// 撤销/重做按钮的禁用态：配置禁用/只读 与 引擎栈可用性 取并集。
// applyMenuConfig 会直接写 el.disabled，若不管 history 会把 Vue 绑定的禁用态覆盖成启用。
function syncHistoryButtons(root = document.body) {
  if (!root || !root.querySelectorAll) return
  for (const [id, available] of [['undo', ui.canUndo], ['redo', ui.canRedo]]) {
    const el = root.querySelector(`.toolbar button[data-menu-id="${id}"]`) as HTMLButtonElement | null
    if (el) el.disabled = !isMenuEnabled(id) || !available
  }
}
function applyMenuConfig(root = document.body) {
  if (!root) return
  const nodes = root.querySelectorAll
    ? root.querySelectorAll('.toolbar button, .titlebar button, .statusbar button, .table-menu button, .img-menu button')
    : []
  for (const el of nodes) {
    const id = menuIdOf(el)
    if (!id) continue
    el.dataset.menuId = id
    el.style.display = isMenuVisible(id) ? '' : 'none'
    // 撤销/重做可用性由栈决定，不由静态菜单配置决定；避免覆盖 Vue 的 :disabled 绑定
    if (id !== 'undo' && id !== 'redo') el.disabled = !isMenuEnabled(id)
  }
  syncHistoryButtons(root)
}

function syncReadOnly() {
  const ed = getEditor()
  if (ed) {
    ed.readOnly = !!ui.readOnly
    if (ed.ime) {
      ed.ime.readOnly = !!ui.readOnly
      ed.ime.setAttribute('aria-readonly', ui.readOnly ? 'true' : 'false')
    }
  }
}

function applyAppConfig(raw) {
  const cfg = raw && typeof raw === 'object' ? raw : {}
  appConfig.language = typeof cfg.language === 'string' ? cfg.language : 'zh-CN'
  appConfig.readOnly = !!cfg.readOnly
  appConfig.menus = {}
  for (const [key, value] of Object.entries(cfg.menus || {})) {
    const id = TITLE_MENU.find(([prefix]) => key === prefix)?.[1] || key
    const v = value === true ? { visible: true, enabled: true } : (value && typeof value === 'object' ? value : {})
    appConfig.menus[id] = v
  }
  ui.readOnly = appConfig.readOnly
  initLocale(appConfig.language)
  syncReadOnly()
  applyMenuConfig()
  setIntegrationConfig(cfg)
}

// 运行时更新集成参数；documentUrl 变化时重新打开，同值重复设置不重复下载。
function setIntegrationConfig(patch: any = {}) {
  if (!patch || typeof patch !== 'object') return
  if ('documentUrlCredentials' in patch) documentUrlCredentials = patch.documentUrlCredentials || 'same-origin'
  if ('saveCallbackField' in patch) saveCallbackField = patch.saveCallbackField || 'file'
  if ('saveCallbackCredentials' in patch) saveCallbackCredentials = patch.saveCallbackCredentials || 'same-origin'
  if ('saveCallbackUrl' in patch) saveCallbackUrl = patch.saveCallbackUrl || null
  if ('documentUrl' in patch) {
    const next = patch.documentUrl || null
    if (next !== documentUrl) {
      documentUrl = next
      if (ed && next && next !== loadedDocumentUrl) {
        loadedDocumentUrl = next
        openDocFromUrl(next)
      }
    }
  }
}

async function loadAppConfig() {
  if (!CONFIG_URL) { applyAppConfig({}); return null }
  try {
    const res = await fetch(CONFIG_URL, { cache: 'no-cache' })
    if (res.ok) {
      const cfg = await res.json()
      applyAppConfig(cfg)
      return cfg
    }
  } catch (e) { /* 配置文件缺失时保持默认全可用 */ }
  applyAppConfig({})
  return null
}

  // ---- 文档读写与配置（供 KwebDocEditor props/expose 使用） ----
  function getDoc() { return ed ? M.serialize(ed.doc) : null }
  function setDoc(json: any, opts2: any = {}) {
    if (!ed) return
    let doc
    try { doc = typeof json === 'string' ? M.deserialize(json) : json }
    catch (e) { reportError(e, 'setDoc'); return }
    ed.loadDoc(doc)
    ui.title = doc.title || '未命名文档'
    if (opts2.resetHistory) { ed.undoStack = []; ed.redoStack = [] }
    if (opts2.scrollTop !== false) { const vp = getViewport(); if (vp) vp.scrollTop = 0 }
    syncUi()
    emit('change', { doc: M.serialize(ed.doc), source: 'api' })
  }
  function setReadOnly(value) {
    const next = !!value
    ui.readOnly = next
    appConfig.readOnly = next
    if (ed) {
      ed.readOnly = next
      if (ed.ime) { ed.ime.readOnly = next; try { ed.ime.setAttribute('aria-readonly', next ? 'true' : 'false') } catch (e) { /* ignore */ } }
    }
    applyMenuConfig()
  }
  function setLocaleLanguage(lang) { setLocale(lang); ui.language = locale.value }

  // ---- core i18n (t) ----
  const coreI18n = createI18n(opts.language, opts.messages)
  function t(key, params) {
    const direct = coreI18n.t(key, params)
    if (direct !== key) return direct
    // 兼容旧中文原句 key：zh -> en
    if (locale.value !== 'zh-CN' && Object.prototype.hasOwnProperty.call(ZH_EN, key)) return ZH_EN[key]
    return key
  }

  // ---- 对外返回 ----
  return {
    ui, locale, appConfig, CONFIG_URL, portalTarget: opts.portalTarget,
    getEditor, initEditor, destroyEditor, refreshTableAnchor, closeContextMenu,
    saveLocal, runCmd, openPageNumDialog, confirmDialog, cancelDialog,
    pushFontRecent, getFontRecents, importDocxFile, insertImageFile, replaceImageFile,
    jumpToHeading, openFind, closeFind, setFindTab, setFindOption, setFindMode,
    runFind, gotoMatch, nextMatch, replaceCurrent, replaceAll, setTitle, setLineSpacing,
    applyI18n, startI18nObserver, stopI18nObserver, initLocale,
    menuIdOf, isMenuVisible, isMenuEnabled, isCommandAllowed, applyMenuConfig, syncReadOnly,
    applyAppConfig, loadAppConfig, t, on, off, emit,
    getDoc, setDoc, setReadOnly, setLocale: setLocaleLanguage,
    openDocFromUrl, setIntegrationConfig,
    // 内部帮助方法（KwebDocEditor 使用）
    _opts: opts, _reportError: reportError,
    _setViewportGetter(fn) { getViewport = fn },
    getViewport,
  }
}
