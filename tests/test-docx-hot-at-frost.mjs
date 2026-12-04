import { exe, BASE_URL, fixture } from './_env.mjs'
// HOT/AT/霜点表：表格渲染回归。
// 1) 显式 tblCellMar left/right=0 必须按零边距排版，否则表头上标被挤到下一行；
// 2) 占满版心且带 w:tblpPr 的表退化为普通整行表，备注不再绕排到右侧；
// 3) 表 9.3-1 的 14 行完整落在同一页。
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errs = []
page.on('pageerror', (e) => errs.push(String(e)))

let pass = 0, fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name) }
  else { fail++; console.log('FAIL', name, typeof extra === 'string' ? extra : JSON.stringify(extra)) }
}

await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.setInputFiles('input[type=file]', fixture('hot-at-frost.docx'))
await page.waitForFunction(() => window.__kwebEd?.doc?.body?.length > 200, null, { timeout: 60000 })

const info = await page.evaluate(() => {
  const ed = window.__kwebEd
  const tables = ed.doc.body.filter((b) => b.type === 'table')
  const rowsOn = (n) => ed.layout.pages[n - 1]?.body?.filter((x) => x.kind === 'tablerow').length || 0
  const row0 = ed.layout.pages[1]?.body?.find((x) => x.kind === 'tablerow')
  // 表格必须铺满**所属分节**的版心（不能沿用首页纵向版心 604）：HOT/AT 表除封面目录外
  // 全在 A4 横向分节（版心 933），kdocs 下表格左右都贴页边距。
  const secs = ed.doc.body.reduce((acc, b) => {
    if (b.type === 'sectbreak') acc.push({ page: b.page, margins: b.margins, blocks: [] })
    else acc[acc.length - 1].blocks.push(b)
    return acc
  }, [{ page: ed.doc.page, margins: ed.doc.margins, blocks: [] }])
  const widths = []
  for (const s of secs) {
    const cw = s.page.w - s.margins.left - s.margins.right
    for (const b of s.blocks) {
      if (b.type !== 'table') continue
      widths.push({ w: Math.round((b.colWidths || []).reduce((a, c) => a + c, 0)), cw: Math.round(cw) })
    }
  }
  // 渲染侧校验：第 4 页表格的左右边框应分别贴着左右页边距。
  const page4 = ed.renderer.pageEls[3]
  const cells = [...page4.querySelectorAll('rect')]
    .filter((r) => (+r.getAttribute('height') || 0) > 10)
    .map((r) => ({ x: +(r.getAttribute('x') || 0), right: +(r.getAttribute('x') || 0) + (+r.getAttribute('width') || 0) }))
  return {
    tables: tables.length,
    floats: tables.filter((t) => t.float).length,
    zeroMar: tables.filter((t) => t.cellMar && t.cellMar.left === 0 && t.cellMar.right === 0).length,
    pages: ed.layout.pages.length,
    p2rows: rowsOn(2),
    p4rows: rowsOn(4),
    firstRowH: row0 ? Math.round(row0.height) : -1,
    widths,
    minLeft: cells.length ? Math.round(Math.min(...cells.map((c) => c.x))) : -1,
    maxRight: cells.length ? Math.round(Math.max(...cells.map((c) => c.right))) : -1,
  }
})

const fullWidth = info.widths.filter((x) => x.w >= x.cw - 12).length
ok('导入 9 张表格', info.tables === 9, info)
ok('显式零边距被识别', info.zeroMar >= 6, info)
ok('满版浮动表退化为普通表（无绕排）', info.floats === 0, info)
ok('表格按所属分节铺满版心', fullWidth === info.widths.length - 1, info.widths)
ok('表 9.3-1 的 14 行完整落在第 2 页', info.p2rows === 14, info)
ok('表 9.3-1 表头不被上标撑高', info.firstRowH <= 95, info)
ok('表 9.3-2 整表 5 行落在第 4 页', info.p4rows === 5, info)
ok('表 9.3-2 左缘贴页边距', info.minLeft >= 90 && info.minLeft <= 100, info.minLeft)
ok('表 9.3-2 右缘贴版心右边界', info.maxRight >= 1010 && info.maxRight <= 1035, info.maxRight)
ok('总页数不回退（<=26）', info.pages <= 26, info)
ok('无页面错误', errs.length === 0, errs.join(' | '))

console.log(`RESULT ${pass}/${pass + fail} passed`)
await browser.close()
if (fail) process.exit(1)
