import { exe, BASE_URL } from './_env.mjs'
// 表格宽度适应版心：docx tblInd（tb.indLeftPx）必须清除，表格左右缘都贴合版心。
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } })
const results = []
const errs = []
page.on('pageerror', (e) => errs.push('PAGEERR ' + String(e)))
let n = 0
const check = (name, cond, detail) => {
  n++
  results.push(`${cond ? 'PASS' : 'FAIL'} [${n}] ${name}${cond ? '' : ' :: ' + JSON.stringify(detail)}`)
}

await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(500)

// 注入带 tblInd 左缩进的表格（模拟 docx 科目表），并让当前光标落在表内以显示表格菜单
await page.evaluate(() => {
  const ed = window.__kwebEd
  let uid = 9000
  const para = (t) => ({ uid: uid++, type: 'p', align: 'left', indent: 0, lineSpacing: 1, runs: [{ t: 'text', text: t }] })
  const cell = (t) => ({ colSpan: 1, paras: [para(t)] })
  const tb = {
    uid: uid++, type: 'table', indLeftPx: 60, colWidths: [140, 180, 300],
    rows: [
      { cells: [cell('序号'), cell('科目编码'), cell('会计科目名称')] },
      { cells: [cell('一、资产类'), cell('1003'), cell('国库现金管理存款')] }
    ]
  }
  ed.doc.body = [para('会计科目如下：'), tb]
  ed.caret = { pid: tb.rows[0].cells[0].paras[0].uid, off: 0 }
  ed.sel = ed.collapsedSel()
  ed.flatCache = null
  ed.relayout()
  ed.focusCell(tb.rows[0].cells[0])
  ed.relayout()
})
await page.waitForTimeout(300)

const read = () => page.evaluate(() => {
  const ed = window.__kwebEd
  const tb = ed.doc.body.find((b) => b.type === 'table')
  const rows = []
  for (const pg of ed.layout.pages) for (const it of pg.body) if (it.kind === 'tablerow') rows.push(it)
  const rects = rows[0]?.drawRects || []
  const m = ed.layout.pages[0]?.margins || {}
  const left = m.left || 0
  const contentW = ed.contentWidth()
  return {
    ind: tb?.indLeftPx || 0,
    sum: (tb?.colWidths || []).reduce((a, b) => a + b, 0),
    left, contentW, right: left + contentW,
    x0: rects[0]?.x ?? null,
    x1: rects.length ? rects[rects.length - 1].x + rects[rects.length - 1].w : null,
    menu: !!document.querySelector('.table-menu')
  }
})

const before = await read()
check('构造表格带 docx 左缩进', before.ind === 60, before)
check('适配前表格左缘在版心左缘右侧', Math.abs(before.x0 - (before.left + before.ind)) < 2, before)
check('适配前表格右缘超出版心', before.x1 > before.right + 40, before)
check('表格菜单已显示', before.menu === true, before)

// 走真实菜单：平均分布列宽 → 表格宽度适应版心
await page.locator('.table-menu button[title="平均分布列宽"]').click()
await page.waitForTimeout(120)
await page.locator('.table-menu .tm-panel button', { hasText: '表格宽度适应版心' }).click()
await page.waitForTimeout(350)

const after = await read()
check('适应版心清除左缩进', after.ind === 0, after)
check('适应版心列宽总和等于版心宽', Math.abs(after.sum - after.contentW) <= 2, after)
check('适应版心后表格左缘贴版心左缘', Math.abs(after.x0 - after.left) <= 2, after)
check('适应版心后表格右缘贴版心右缘', Math.abs(after.x1 - after.right) <= 2, after)
check('无页面错误', errs.length === 0, errs)

console.log(results.join('\n'))
await browser.close()
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0)
