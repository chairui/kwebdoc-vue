// 回归：导入文档后再次进入 #/editor 必须是完全空白页
// （不恢复上次导入/编辑的文档；空白页无欢迎文案/说明文字）
import { exe, BASE_URL, fixture } from './_env.mjs'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1100, height: 820 } })
const errors = []
page.on('pageerror', e => errors.push(String(e)))

const editorUrl = BASE_URL.split('#')[0] + '#/editor'
await page.goto(editorUrl, { waitUntil: 'networkidle' })
await page.waitForTimeout(1500)

// 1. 初始空白
const initial = await page.evaluate(() => {
  const ed = window.__kwebEd
  return { blocks: ed?.doc?.body?.length ?? -1, text: (ed?.doc?.body || []).map(b => (b.text || '')).join('') }
})

// 2. 导入示例文档
await page.setInputFiles('input[type=file]', fixture('sample.docx'))
await page.waitForTimeout(2500)
const afterImport = await page.evaluate(() => (window.__kwebEd?.doc?.body || []).length)

// 3. 回到宣传页再进编辑器（模拟重新进入）
await page.evaluate(() => { location.hash = '#/' })
await page.waitForTimeout(500)
await page.evaluate(() => { location.hash = '#/editor' })
await page.waitForTimeout(1800)
const reentry = await page.evaluate(() => {
  const ed = window.__kwebEd
  const body = ed?.doc?.body || []
  return {
    blocks: body.length,
    text: body.map(b => (b.text || '') || (b.runs || []).map(r => r.text || '').join('')).join(''),
  }
})

let pass = 0, fail = 0
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  PASS', name) }
  else { fail++; console.log('  FAIL', name, JSON.stringify(detail)) }
}
check('初始进入文档为空（仅 1 个空段落）', initial.blocks === 1 && initial.text.length === 0, initial)
check('导入后文档非空', afterImport > 10, { afterImport })
check('重新进入恢复空白（仅 1 个空段落）', reentry.blocks === 1, reentry)
check('重新进入无残留文字', reentry.text.length === 0, reentry)
check('空白页无欢迎/说明文案', !/欢迎使用|自研|技术路线|导入 \.docx/.test(reentry.text), reentry)
check('无运行时错误', errors.length === 0, errors)

console.log(`\n空白页回归 ${pass}/${pass + fail}`)
await browser.close()
process.exit(fail ? 1 : 0)
