// 宣传页中英文文案。两个 demo 各自维护一份，保持发布仓库独立。
export type Lang = 'zh' | 'en'

export interface FeatureCopy {
  title: string
  desc: string
  alt: string
}

export interface StatCopy {
  value: string
  label: string
}

export interface ArchCardCopy {
  tag: string
  desc: string
}

export interface RoadmapCardCopy {
  tag: string
  title: string
  desc: string
}

export interface LandingCopy {
  navFeatures: string
  navSample: string
  navArch: string
  navRoadmap: string
  langLabel: string
  heroBadge: string
  heroTitleLead: string
  heroTitleEm: string
  heroDesc: string
  heroCtaPrimary: string
  heroCtaSecondary: string
  heroVisualLabel: string
  heroFloatTitle: string
  heroFloatCells: string
  heroFloatConfirm: string
  stats: StatCopy[]
  featuresKicker: string
  featuresTitle: string
  featuresDescLead: string
  featuresDescTail: string
  features: FeatureCopy[]
  sampleKicker: string
  sampleTitle: string
  sampleDescLead: string
  sampleDescTail: string
  sampleSource: string
  sampleTags: string[]
  sampleDownload: string
  sampleOpen: string
  editorSampleBtn: string
  editorSampleLoading: string
  sampleDocTag: string
  archKicker: string
  archTitle: string
  archDesc: string
  archCards: ArchCardCopy[]
  archNote: string
  roadmapKicker: string
  roadmapTitle: string
  roadmapDesc: string
  roadmapCards: RoadmapCardCopy[]
  roadmapNote: string
  finalTitle: string
  finalDesc: string
  finalCta: string
  footerAuthor: string
  footerTagline: string
  footerDisclaimer: string
}

export const LANDING_COPY: Record<Lang, LandingCopy> = {
  zh: {
    navFeatures: '核心能力',
    navSample: '示例文档',
    navArch: '技术架构',
    navRoadmap: '下一步',
    langLabel: '语言',
    heroBadge: '无后台服务依赖 · 纯前端架构',
    heroTitleLead: '在浏览器里，',
    heroTitleEm: '写一份真正规范的 Word 文档',
    heroDesc: 'kwebdoc 是一套对标 Kdocs、腾讯文档的在线 Word 编辑器。文档模型、分页排版、SVG 逐页渲染、编辑交互与 docx 导入导出均由独立内核实现，不依赖任何 UI 框架，也无需后台服务支撑。',
    heroCtaPrimary: '立即进入编辑器',
    heroCtaSecondary: '查看示例文档',
    heroVisualLabel: '编辑器界面示意',
    heroFloatTitle: '插入表格',
    heroFloatCells: '8 × 2 单元格',
    heroFloatConfirm: '确定',
    stats: [
      { value: '0', label: '后台服务依赖' },
      { value: 'SVG', label: '逐页精准渲染' },
      { value: 'DOCX', label: '导入导出闭环' },
      { value: 'UI Free', label: '框架无关内核' },
    ],
    featuresKicker: 'Features',
    featuresTitle: '熟悉的 Word 编辑体验，逐项还原',
    featuresDescLead: '下面的局部截图均来自真实编辑器，使用示例文档 ',
    featuresDescTail: ' 演示表格、图片、文字颜色与查找等高频场景。',
    features: [
      {
        title: '表格菜单',
        desc: '从网格插入、行列操作到单元格合并，复杂表格也能在文档内直接完成。',
        alt: '真实编辑器中的插入表格菜单',
      },
      {
        title: '图片浮动菜单',
        desc: '选中图片即可调出浮动工具条，支持环绕、对齐、缩放与压缩等常用操作。',
        alt: '真实编辑器中的图片浮动菜单',
      },
      {
        title: '文字颜色与高亮',
        desc: '字体、字号、颜色、高亮与清除格式统一覆盖，复杂行内样式一次到位。',
        alt: '真实编辑器中的字体颜色面板',
      },
      {
        title: '搜索查询',
        desc: '输入关键词即时定位并高亮命中，长文档也能快速找到目标段落与章节。',
        alt: '真实编辑器中的查找面板与匹配结果',
      },
    ],
    sampleKicker: 'Sample document',
    sampleTitle: '拿一份真实 docx 开始体验',
    sampleDescLead: '演示页使用 ',
    sampleDescTail: ' 作为示例文件：它包含内联格式、字体、表格、图片、列表、链接与目录等章节，可以直观检验解析、排版与渲染效果。',
    sampleSource: '测试文件来源：',
    sampleTags: ['内联文本格式', '多级与嵌套表格', '图片环绕定位', '项目符号与编号'],
    sampleDownload: '只读模式查看文档',
    sampleOpen: '在编辑器中打开示例',
    editorSampleBtn: '载入示例文档',
    editorSampleLoading: '正在载入…',
    sampleDocTag: 'sample.docx · 示例',
    archKicker: 'Architecture',
    archTitle: '一个内核，两种界面',
    archDesc: '核心能力集中在独立内核，Vue 与 React 包只负责框架适配，业务系统按需选择即可。',
    archCards: [
      { tag: 'C', desc: '文档模型、分页排版、SVG 渲染、编辑命令与 docx 解析导出。' },
      { tag: 'V', desc: '实例级 runtime 与注入式组合式 API，提供 KwebDocEditor 与子组件。' },
      { tag: 'R', desc: 'useSyncExternalStore 桥接核心状态，原生 React 组件与 StrictMode 安全。' },
    ],
    archNote: '无后台服务依赖：解析、排版、渲染与编辑都在浏览器端完成；可静态部署，也更利于数据本地化与私有化场景。',
    roadmapKicker: 'Roadmap',
    roadmapTitle: '下一步：更多格式，更多导出方式',
    roadmapDesc: '以下能力正在规划中，将延续统一的文档模型与排版内核。',
    roadmapCards: [
      { tag: 'W', title: 'WPS 文档格式', desc: '支持 WPS 文档导入，沿用现有文档模型与排版流程，无需额外排版引擎。' },
      { tag: 'M', title: '导出 Markdown', desc: '将文档导出为 Markdown 文件，便于在笔记、博客与代码仓库中继续复用内容。' },
    ],
    roadmapNote: '以上为规划中的能力，具体支持范围与发布时间以版本说明为准。',
    finalTitle: '现在就打开编辑器',
    finalDesc: '导入示例文档，试试表格菜单、图片浮动工具、文字颜色与搜索查询。',
    finalCta: '进入 kwebdoc 编辑器',
    footerAuthor: '作者：',
    footerTagline: '框架无关 · 无后台服务依赖 · 浏览器端完成',
    footerDisclaimer: '免责声明',
  },
  en: {
    navFeatures: 'Features',
    navSample: 'Sample',
    navArch: 'Architecture',
    navRoadmap: 'Roadmap',
    langLabel: 'Language',
    heroBadge: 'No backend required · Pure front-end',
    heroTitleLead: 'A proper Word document,',
    heroTitleEm: 'right in your browser',
    heroDesc: 'kwebdoc is an online Word editor benchmarked against Kdocs and Tencent Docs. The document model, paginated layout, per-page SVG rendering, editing interactions and DOCX import/export all live in a framework-independent core, with no backend service required.',
    heroCtaPrimary: 'Open the editor',
    heroCtaSecondary: 'View sample document',
    heroVisualLabel: 'Editor interface preview',
    heroFloatTitle: 'Insert table',
    heroFloatCells: '8 × 2 cells',
    heroFloatConfirm: 'OK',
    stats: [
      { value: '0', label: 'Backend dependencies' },
      { value: 'SVG', label: 'Precise page rendering' },
      { value: 'DOCX', label: 'Round-trip import & export' },
      { value: 'UI Free', label: 'Framework-agnostic core' },
    ],
    featuresKicker: 'Features',
    featuresTitle: 'Familiar Word editing, feature by feature',
    featuresDescLead: 'These close-up screenshots come from the real editor. The sample document ',
    featuresDescTail: ' demonstrates tables, images, text colors and find & replace — the everyday essentials.',
    features: [
      {
        title: 'Table menu',
        desc: 'Insert from a grid, add or remove rows and columns, and merge cells — all inside the document.',
        alt: 'Insert table menu in the real editor',
      },
      {
        title: 'Image floating menu',
        desc: 'Select an image to reveal a floating toolbar with wrapping, alignment, resizing and compression.',
        alt: 'Image floating menu in the real editor',
      },
      {
        title: 'Text color & highlight',
        desc: 'Font, size, color, highlight and clear formatting in one place for complex inline styles.',
        alt: 'Font color panel in the real editor',
      },
      {
        title: 'Find & replace',
        desc: 'Type a keyword to locate and highlight matches instantly, even in long documents.',
        alt: 'Find panel and matches in the real editor',
      },
    ],
    sampleKicker: 'Sample document',
    sampleTitle: 'Start with a real DOCX file',
    sampleDescLead: 'The demo uses ',
    sampleDescTail: ' as its sample file: inline formatting, fonts, tables, images, lists, links and a table of contents are included so you can check parsing, layout and rendering at a glance.',
    sampleSource: 'Source file: ',
    sampleTags: ['Inline text formatting', 'Nested tables', 'Image wrapping', 'Bullets & numbering'],
    sampleDownload: 'View document (read-only)',
    sampleOpen: 'Open sample in editor',
    editorSampleBtn: 'Load sample doc',
    editorSampleLoading: 'Loading…',
    sampleDocTag: 'sample.docx · Sample',
    archKicker: 'Architecture',
    archTitle: 'One core, two interfaces',
    archDesc: 'All core capabilities live in a standalone engine. The Vue and React packages only adapt the framework — pick whichever fits your stack.',
    archCards: [
      { tag: 'C', desc: 'Document model, paginated layout, SVG rendering, editing commands and DOCX parsing/export.' },
      { tag: 'V', desc: 'Instance-level runtime and injectable composition API, with KwebDocEditor and subcomponents.' },
      { tag: 'R', desc: 'useSyncExternalStore bridge to core state, native React components and StrictMode safety.' },
    ],
    archNote: 'No backend required: parsing, layout, rendering and editing all happen in the browser. Deploy statically and keep data local for private scenarios.',
    roadmapKicker: 'Roadmap',
    roadmapTitle: 'Next up: more formats, more ways to export',
    roadmapDesc: 'The following capabilities are planned and will build on the same document model and layout core.',
    roadmapCards: [
      { tag: 'W', title: 'WPS documents', desc: 'Import WPS documents through the existing document model and layout pipeline, with no second rendering engine.' },
      { tag: 'M', title: 'Markdown export', desc: 'Export documents as Markdown files for reuse in notes, blogs and code repositories.' },
    ],
    roadmapNote: 'These are planned capabilities; scope and timing follow future release notes.',
    finalTitle: 'Open the editor now',
    finalDesc: 'Import the sample document and try the table menu, image toolbar, text colors and find & replace.',
    finalCta: 'Open kwebdoc editor',
    footerAuthor: 'Author: ',
    footerTagline: 'Framework-agnostic · No backend · All in the browser',
    footerDisclaimer: 'Disclaimer',
  },
}

const STORAGE_KEY = 'kw-landing-lang'

export function detectLang(): Lang {
  // ?lang=en / ?lang=zh 便于直接分享指定语言的链接
  const fromUrl = new URLSearchParams(window.location.search).get('lang')
  if (fromUrl === 'zh' || fromUrl === 'en') return fromUrl
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved === 'zh' || saved === 'en') return saved
  } catch {
    // localStorage may be unavailable in private mode
  }
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

export function applyLang(lang: Lang): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, lang)
  } catch {
    // ignore storage failures
  }
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
  const url = new URL(window.location.href)
  if (url.searchParams.has('lang') && url.searchParams.get('lang') !== lang) {
    url.searchParams.set('lang', lang)
    window.history.replaceState(null, '', url)
  }
}
