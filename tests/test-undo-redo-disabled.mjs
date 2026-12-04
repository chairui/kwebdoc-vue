import { exe, BASE_URL } from './_env.mjs'
// 撤销/重做按钮禁用态：栈空置灰，有可撤销操作时启用，撤销后重做启用，新操作清空重做栈。
// 参考 kdocs：不可撤销/不可重做时图标置灰且不可点击。
import { chromium } from 'playwright-core'

const results = []
let n = 0
const check = (name, cond, detail) => {
  n++
  results.push(`${cond ? 'PASS' : 'FAIL'} [${n}] ${name}${cond ? '' : ' :: ' + JSON.stringify(detail)}`)
}

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } })
page.on('pageerror', (e) => results.push('PAGEERR ' + String(e)))
await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(400)

// undo/redo 按钮取主工具栏那一组（每组各两个 title 相同）
const undoBtn = () => page.locator('.toolbar-main .tgroup button[title^="撤销"]')
const redoBtn = () => page.locator('.toolbar-main .tgroup button[title^="重做"]')
const disabled = async (loc) => loc.evaluate((b) => b.disabled)

// 1. 初始：两个栈都空，按钮禁用
check('初始撤销按钮禁用', await disabled(undoBtn()) === true, { disabled: await disabled(undoBtn()) })
check('初始重做按钮禁用', await disabled(redoBtn()) === true, { disabled: await disabled(redoBtn()) })

// 2. 制造一次可撤销操作（走引擎 API，确保 pushUndo 入栈）
await page.evaluate(() => {
  const ed = window.__kwebEd
  ed.doc.body = [{ uid: 900, type: 'p', runs: [{ t: 'text', text: '撤销测试文本' }], indent: 0, lineSpacing: 1 }]
  ed.loadDoc(ed.doc)
  ed.setSel({ pid: 900, off: 0 }, { pid: 900, off: 0 })
  ed.pushSnapshot('测试输入')
  ed.relayout()
})
await page.waitForTimeout(200)
check('有可撤销操作时撤销按钮启用', await disabled(undoBtn()) === false, { disabled: await disabled(undoBtn()) })
check('未撤销时重做按钮仍禁用', await disabled(redoBtn()) === true, { disabled: await disabled(redoBtn()) })

// 3. 点击撤销：撤销栈清空、重做栈非空
await undoBtn().click()
await page.waitForTimeout(200)
check('撤销后撤销按钮禁用', await disabled(undoBtn()) === true, { disabled: await disabled(undoBtn()) })
check('撤销后重做按钮启用', await disabled(redoBtn()) === false, { disabled: await disabled(redoBtn()) })

// 4. 点击重做：恢复原状
await redoBtn().click()
await page.waitForTimeout(200)
check('重做后撤销按钮重新启用', await disabled(undoBtn()) === false, { disabled: await disabled(undoBtn()) })
check('重做后重做按钮禁用', await disabled(redoBtn()) === true, { disabled: await disabled(redoBtn()) })

// 5. 禁用态下点击不产生变更（幂等，不报错）
await page.evaluate(() => { const ed = window.__kwebEd; ed.clearFormat(); ed.relayout(); window.__cut = ed.getDoc ? ed.getDoc() : JSON.stringify(ed.doc) })
await page.waitForTimeout(150)
await redoBtn().click({ force: true }).catch(() => {})
await page.waitForTimeout(150)
const after = await page.evaluate(() => { const ed = window.__kwebEd; return ed.getDoc ? ed.getDoc() : JSON.stringify(ed.doc) })
check('禁用态重做点击不改变文档', after === await page.evaluate(() => window.__cut), null)

console.log(results.join('\n'))
await browser.close()
process.exit(results.some((r) => r.startsWith('FAIL') || r.startsWith('PAGEERR')) ? 1 : 0)
