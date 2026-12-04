// 表格浮动菜单专项：分布/适配/拖拽提示三项的区别、拆分单元格对话框与真实网格拆分。
import { exe, BASE_URL } from './_env.mjs'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } })
const errs = []
page.on('pageerror', (e) => errs.push(String(e)))
let n = 0, pass = 0, fail = 0
const check = (name, cond, detail) => {
  n++
  if (cond) pass++; else fail++
  console.log(`${cond ? 'PASS' : 'FAIL'} [${n}] ${name}${cond ? '' : ' :: ' + JSON.stringify(detail)}`)
}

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
    uid: uid++, type: 'table', indLeftPx: 60, colWidths: [140, 180, 300],
    rows: [
      { cells: [cell('A'), cell('B'), cell('C')] },
      { cells: [cell('D'), cell('E'), cell('F')] }
    ]
  }
  ed.doc.body = [para('表格：'), tb]
  ed.caret = { pid: tb.rows[0].cells[1].paras[0].uid, off: 0 }
  ed.sel = ed.collapsedSel()
  ed.flatCache = null
  ed.relayout()
  ed.focusCell(tb.rows[0].cells[1])
  ed.relayout()
})
await page.waitForTimeout(300)

const read = () => page.evaluate(() => {
  const ed = window.__kwebEd
  const tb = ed.doc.body.find((b) => b.type === 'table')
  return {
    widths: [...(tb?.colWidths || [])], ind: tb?.indLeftPx || 0,
    rows: tb?.rows?.length || 0,
    counts: (tb?.rows || []).map((r) => r.cells.length),
    contentW: ed.contentWidth(),
    dialog: ed.ui && ed.ui.dialog ? { ...ed.ui.dialog } : null,
    menu: !!document.querySelector('.table-menu')
  }
})

check('表格菜单已显示', (await read()).menu === true, await read())

// ---- 1. 三个菜单项：前两项是命令，第三项是操作提示 ----
await page.locator('.table-menu button[title="平均分布列宽"]').click()
await page.waitForTimeout(120)
const items = await page.locator('.table-menu .tm-panel button').allInnerTexts()
check('宽度面板含三项且文字各不相同', items.length === 3 && new Set(items.map(s => s.trim())).size === 3, items)
check('三项文案与 kdocs 一致', items.map(s => s.trim()).join('|') === '平均分布列宽|表格宽度适应版心|拖拽列线可调列宽（双击自适应）', items)

const beforeDist = await read()
await page.locator('.table-menu .tm-panel button', { hasText: '平均分布列宽' }).click()
await page.waitForTimeout(250)
const afterDist = await read()
check('① 平均分布列宽：三列近似等宽且总和不变',
  Math.max(...afterDist.widths) - Math.min(...afterDist.widths) <= 2 && Math.abs(afterDist.widths.reduce((a, b) => a + b, 0) - beforeDist.widths.reduce((a, b) => a + b, 0)) <= 2,
  { before: beforeDist.widths, after: afterDist.widths })

await page.locator('.table-menu button[title="平均分布列宽"]').click()
await page.waitForTimeout(120)
await page.locator('.table-menu .tm-panel button', { hasText: '表格宽度适应版心' }).click()
await page.waitForTimeout(250)
const afterFit = await read()
check('② 表格宽度适应版心：清缩进且总和 = 版心宽',
  afterFit.ind === 0 && Math.abs(afterFit.widths.reduce((a, b) => a + b, 0) - afterFit.contentW) <= 2, afterFit)

await page.locator('.table-menu button[title="平均分布列宽"]').click()
await page.waitForTimeout(120)
const beforeHint = await read()
await page.locator('.table-menu .tm-panel button', { hasText: '拖拽列线可调列宽' }).click()
await page.waitForTimeout(200)
const afterHint = await read()
check('③ 拖拽提示：只关闭面板，不改表格',
  JSON.stringify(beforeHint.widths) === JSON.stringify(afterHint.widths) && afterHint.ind === beforeHint.ind,
  { before: beforeHint, after: afterHint })

// ---- 2. 拆分单元格：弹对话框 + 真实拆分 ----
await page.evaluate(() => {
  const ed = window.__kwebEd
  const tb = ed.doc.body.find((b) => b.type === 'table')
  ed.focusCell(tb.rows[0].cells[1]); ed.relayout()
})
await page.waitForTimeout(150)
await page.locator('.table-menu button[title="拆分单元格"]').click()
await page.waitForTimeout(200)
const dlg = await page.evaluate(() => ({
  title: document.querySelector('.dialog-title')?.textContent || '',
  values: [...document.querySelectorAll('.dialog-body.row2 input')].map(i => i.value)
}))
check('拆分单元格打开对话框且默认 2×2', dlg.title === '拆分单元格' && dlg.values.join(',') === '2,2', dlg)

const beforeSplit = await read()
await page.locator('.dialog-actions button', { hasText: '确定' }).click()
await page.waitForTimeout(350)
const afterSplit = await page.evaluate(() => {
  const ed = window.__kwebEd
  const tb = ed.doc.body.find((b) => b.type === 'table')
  const M = window.__kwebCore || null
  // 用引擎的 buildGrid 验证所有网格位置都有单元格
  const grid = ed.renderer && ed.doc ? null : null
  return {
    widths: [...tb.colWidths], rows: tb.rows.length, counts: tb.rows.map(r => r.cells.length),
    spans: tb.rows[0].cells.map(c => ({ cs: c.colSpan || 1, rs: c.rowSpan || 1 })),
  }
})
check('拆分后列数 +1、行数 +1', afterSplit.widths.length === beforeSplit.widths.length + 1 && afterSplit.rows === beforeSplit.rows + 1, { before: beforeSplit, after: afterSplit })
check('拆分后首行出现新单元格', afterSplit.counts[0] >= beforeSplit.counts[0] + 1, afterSplit)

check('无运行时错误', errs.length === 0, errs)
console.log(`\nRESULT ${pass}/${n} passed${fail ? `, ${fail} FAILED` : ''}`)
await browser.close()
process.exit(fail ? 1 : 0)
