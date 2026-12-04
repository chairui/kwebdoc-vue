// Vue 表格浮动菜单滚动跟随基准对照：React 端修复后行为应与 Vue 完全一致。
// Vue 版 TableMenu.vue 在 onMounted 里用 window scroll(capture) 调 refreshTableAnchor()。
import { exe, BASE_URL } from './_env.mjs'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
const errs = []
page.on('pageerror', (e) => errs.push(String(e)))
let n = 0, pass = 0, fail = 0
const check = (name, cond, detail) => {
  n++
  if (cond) pass++; else fail++
  console.log(`${cond ? 'PASS' : 'FAIL'} [${n}] ${name}${cond ? '' : ' :: ' + JSON.stringify(detail)}`)
}
const expectTop = (a) => (a.top - 36 - 6 < 8 ? a.top + 6 : a.top - 36 - 6)
const near = (a, b, tol = 1.2) => Math.abs(a - b) <= tol
const scrollTo = (v) => page.evaluate((x) => {
  const el = document.querySelector('#viewport') || document.querySelector('.viewport')
  if (el) el.scrollTop = x
}, v)
const snap = () => page.evaluate(() => {
  const m = document.querySelector('.table-menu')
  const a = window.__kwebEd.tableAnchor()
  const el = document.querySelector('#viewport') || document.querySelector('.viewport')
  return { menuTop: m ? m.getBoundingClientRect().top : null, anchorTop: a ? a.top : null, scrollTop: el?.scrollTop ?? null }
})

await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await page.waitForFunction(() => !!window.__kwebEd)
await page.evaluate(() => {
  const ed = window.__kwebEd
  let uid = 9000
  const para = (t) => ({ uid: uid++, type: 'p', align: 'left', indent: 0, lineSpacing: 1, runs: [{ t: 'text', text: t }] })
  const cell = (t) => ({ colSpan: 1, paras: [para(t)] })
  const tb = {
    uid: uid++, type: 'table', colWidths: [140, 180, 300],
    rows: [
      { cells: [cell('A'), cell('B'), cell('C')] },
      { cells: [cell('D'), cell('E'), cell('F')] }
    ]
  }
  const body = [para('表格：'), tb]
  for (let i = 0; i < 80; i++) body.push(para('正文行 ' + i + ' —— 用于制造可滚动内容。'))
  ed.doc.body = body
  ed.caret = { pid: tb.rows[0].cells[1].paras[0].uid, off: 0 }
  ed.sel = ed.collapsedSel()
  ed.flatCache = null
  ed.relayout()
  ed.focusCell(tb.rows[0].cells[1])
  ed.relayout()
})
await page.waitForTimeout(320)
check('Vue 表格浮动菜单初始可见', await page.locator('.table-menu').count() === 1)

const t0 = await snap()
check('Vue 初始菜单贴合锚点公式', near(t0.menuTop, expectTop({ top: t0.anchorTop })), t0)
await scrollTo(60)
await page.waitForTimeout(220)
const t1 = await snap()
check('Vue 滚动 60px 后菜单跟随（位移 -60）', near(t1.menuTop - t0.menuTop, -60), { t0, t1 })
check('Vue 滚动后仍贴合锚点公式', near(t1.menuTop, expectTop({ top: t1.anchorTop })), t1)
await scrollTo(260)
await page.waitForTimeout(220)
const t2 = await snap()
check('Vue 大滚动下方兜底与 React 同口径', near(t2.menuTop, expectTop({ top: t2.anchorTop })), t2)
await scrollTo(0)
await page.waitForTimeout(220)
const t3 = await snap()
check('Vue 回滚后菜单复位', near(t3.menuTop, t0.menuTop), { t0, t3 })
check('Vue 全程无运行时错误', errs.length === 0, errs.slice(0, 3))

console.log(`\n结果: ${pass}/${n} 通过${fail ? `，失败 ${fail}` : ''}`)
await browser.close()
if (fail) process.exit(1)
