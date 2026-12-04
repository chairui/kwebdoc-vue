// 演示站：进入编辑器时自动载入 public/sample.docx
//
// 设计要点：
// - 示例文件只保留一份（public/sample.docx），运行时走与「导入 docx」菜单相同的
//   解析路径，不额外维护一份可能与之不同步的 JSON 初始文档。
// - 只在「首次且本地没有用户文档」时自动载入；一旦载入成功写入独立标记，
//   之后刷新直接沿用 autosave 缓存，不会重复解析、更不会覆盖用户的编辑。
// - #/editor?sample=1（或 ?sample=1）为强制重载入口，便于演示或恢复示例。

export const BLANK_DOC = "{\"title\":\"未命名文档\",\"page\":{\"name\":\"A4\",\"w\":794,\"h\":1123,\"orient\":\"portrait\"},\"margins\":{\"top\":96,\"bottom\":96,\"left\":120,\"right\":120,\"header\":56.733333333333334,\"footer\":66.13333333333333},\"sectPr\":{\"page\":{\"name\":\"A4\",\"w\":794,\"h\":1123,\"orient\":\"portrait\"},\"margins\":{\"top\":96,\"bottom\":96,\"left\":120,\"right\":120,\"header\":56.733333333333334,\"footer\":66.13333333333333},\"startPage\":null},\"header\":{\"show\":false,\"runs\":[{\"t\":\"text\",\"text\":\"\",\"bold\":false,\"italic\":false,\"underline\":false,\"strike\":false,\"color\":null,\"size\":null,\"font\":null,\"hl\":null,\"vertAlign\":null}],\"align\":\"center\",\"border\":false,\"borderStyle\":\"single\",\"borderColor\":\"#999999\",\"borderWidth\":0.7,\"lineSpacing\":1,\"lineRule\":null,\"linePitchPt\":null,\"differentFirst\":false,\"firstRuns\":[{\"t\":\"text\",\"text\":\"\",\"bold\":false,\"italic\":false,\"underline\":false,\"strike\":false,\"color\":null,\"size\":null,\"font\":null,\"hl\":null,\"vertAlign\":null}],\"differentOddEven\":false,\"evenRuns\":[{\"t\":\"text\",\"text\":\"\",\"bold\":false,\"italic\":false,\"underline\":false,\"strike\":false,\"color\":null,\"size\":null,\"font\":null,\"hl\":null,\"vertAlign\":null}],\"pageNum\":false,\"pageNumFormat\":\"x/y\",\"pageNumStyle\":\"decimal\",\"pageNumPos\":\"center\",\"pageNumScope\":\"all\",\"pageNumStart\":1,\"pageNumStartPage\":1},\"footer\":{\"show\":true,\"runs\":[{\"t\":\"text\",\"text\":\"\",\"bold\":false,\"italic\":false,\"underline\":false,\"strike\":false,\"color\":null,\"size\":null,\"font\":null,\"hl\":null,\"vertAlign\":null}],\"align\":\"center\",\"border\":false,\"borderStyle\":\"single\",\"borderColor\":\"#999999\",\"borderWidth\":0.7,\"lineSpacing\":1,\"lineRule\":null,\"linePitchPt\":null,\"differentFirst\":false,\"firstRuns\":[{\"t\":\"text\",\"text\":\"\",\"bold\":false,\"italic\":false,\"underline\":false,\"strike\":false,\"color\":null,\"size\":null,\"font\":null,\"hl\":null,\"vertAlign\":null}],\"differentOddEven\":false,\"evenRuns\":[{\"t\":\"text\",\"text\":\"\",\"bold\":false,\"italic\":false,\"underline\":false,\"strike\":false,\"color\":null,\"size\":null,\"font\":null,\"hl\":null,\"vertAlign\":null}],\"pageNum\":true,\"pageNumFormat\":\"x/y\",\"pageNumStyle\":\"decimal\",\"pageNumPos\":\"center\",\"pageNumScope\":\"all\",\"pageNumStart\":1,\"pageNumStartPage\":1},\"body\":[{\"uid\":1,\"type\":\"p\",\"align\":\"left\",\"bullet\":null,\"indent\":0,\"lineSpacing\":1,\"spaceBefore\":0,\"spaceAfter\":0,\"runs\":[{\"t\":\"text\",\"text\":\"\",\"bold\":false,\"italic\":false,\"underline\":false,\"strike\":false,\"color\":null,\"size\":null,\"font\":null,\"hl\":null,\"vertAlign\":null}]}],\"footnotes\":{}}"

export const SAMPLE_URL = `${import.meta.env.BASE_URL}sample.docx`
export const SAMPLE_FLAG_KEY = 'kwebdoc-sample-loaded-v1'

// #/editor?documentUrl=...&readOnly=1 或 ?readOnly=1 均视为只读查看。
export function isReadOnlyForced(hash = window.location.hash): boolean {
  if (/[?&]readOnly=1(?:&|$)/i.test(hash)) return true
  try {
    return new URLSearchParams(window.location.search).get('readOnly') === '1'
  } catch {
    return false
  }
}

export interface SampleStorageOptions {
  storageKey: string
  legacyStorageKey?: string | null
}

// 引擎默认欢迎文档（M.defaultDoc()）特征：3 段以内且含欢迎文案。
// 用户编辑过的文档一律视为「已有文档」，自动载入不覆盖。
function isPristineDoc(raw: string | null): boolean {
  if (!raw) return true
  try {
    const doc = JSON.parse(raw)
    if (!Array.isArray(doc?.body)) return false
    if (doc.body.length > 3) return false
    return JSON.stringify(doc.body).includes('欢迎使用 kwebdoc')
  } catch {
    return false
  }
}

// 是否应自动载入示例。必须在编辑器组件挂载「之前」调用：
// 编辑器挂载即会 autosave 把默认文档写进 storageKey，之后再判断就不准了。
export function shouldAutoLoadSample(opts: SampleStorageOptions): boolean {
  try {
    // 自动化测试（Playwright/CDP）环境下跳过：测试依赖固定初始文档与
    // __kwebEd 注入时序，自动导入 1.2MB sample.docx 会与其竞争。
    if (navigator.webdriver === true) return false
    if (window.localStorage.getItem(SAMPLE_FLAG_KEY)) return false
    const raw = window.localStorage.getItem(opts.storageKey)
      || (opts.legacyStorageKey ? window.localStorage.getItem(opts.legacyStorageKey) : null)
    if (!isPristineDoc(raw)) return false
  } catch {
    // localStorage 不可用（隐私模式）时保持默认行为
  }
  return true
}

export function markSampleLoaded(): void {
  try { window.localStorage.setItem(SAMPLE_FLAG_KEY, '1') } catch { /* ignore */ }
}

// #/editor?sample=1 或 URL ?sample=1 均视为「强制重新载入示例」
export function isSampleForced(hash = window.location.hash): boolean {
  if (/[?&]sample=1(?:&|$)/.test(hash)) return true
  try {
    return new URLSearchParams(window.location.search).get('sample') === '1'
  } catch {
    return false
  }
}

const SAMPLE_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

// GitHub Pages / 部分 CDN 对 1MB+ 二进制文件的响应体可能长时间挂起（响应头已 200，
// 但 res.blob() 永不完成）。因此改为：宣传页加载时后台预取到内存，点击按钮时直接使用
// 内存副本，不发起新的网络请求；并对每次下载加超时 + 重试，避免静默卡死。
let sampleBlobCache: Blob | null = null
let sampleLoadPromise: Promise<Blob> | null = null

async function downloadSampleBlob(timeoutMs = 15000): Promise<Blob> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(SAMPLE_URL, { cache: 'no-store', signal: controller.signal })
    if (!res.ok) throw new Error(`无法获取 ${SAMPLE_URL}（HTTP ${res.status}）`)
    const blob = await res.blob()
    if (!blob || !blob.size) throw new Error('示例文件内容为空')
    return blob
  } finally {
    clearTimeout(timer)
  }
}

/** 宣传页加载即后台预取；失败自动重试一次，失败后清空句柄以便下次点击重新尝试。 */
export function preloadSample(): void {
  if (sampleBlobCache || sampleLoadPromise) return
  const task = (async () => {
    let lastErr: unknown = null
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const blob = await downloadSampleBlob()
        sampleBlobCache = blob
        sampleLoadPromise = null
        return blob
      } catch (err) {
        lastErr = err
        console.warn('[demo] 预加载 sample.docx 失败，准备重试：', err)
      }
    }
    sampleLoadPromise = null
    throw lastErr instanceof Error ? lastErr : new Error('预加载示例文档失败')
  })()
  sampleLoadPromise = task
  // 后台任务，避免未处理的 rejection
  task.catch(() => {})
}

async function getSampleBlob(): Promise<Blob> {
  if (sampleBlobCache) return sampleBlobCache
  preloadSample()
  return sampleLoadPromise!
}

export async function fetchSampleFile(): Promise<File> {
  const blob = await getSampleBlob()
  return new File([blob], 'sample.docx', { type: SAMPLE_MIME })
}

// 编辑器组件可能为异步挂载，等待其暴露 importDocx 后再调用
export async function waitForEditor(getRef: () => any, timeoutMs = 2000): Promise<boolean> {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const ref = getRef()
    if (ref && typeof ref.importDocx === 'function') return true
    await new Promise((r) => setTimeout(r, 50))
  }
  return false
}
