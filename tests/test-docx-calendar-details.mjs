import { exe, BASE_URL, fixture } from './_env.mjs'
// December 2007 日历表三项细节逐格回归：
// 1) 标题格 cnfStyle=001000000000（只启 firstCol），不套 firstRow 的 22pt，
//    实测 kdocs 标题字高与正文同档，旧实现放大到约 1.9 倍。
// 2) 表头各格 w:vAlign=bottom，Fri 单行须与两行标签的第二行同基线贴下边框。
// 3) 相邻格各写一次共享竖边（sz=24），渲染必须去重，否则 4px 叠成 8px。
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } })
const errs = []
page.on('pageerror', (e) => errs.push('PAGEERR ' + String(e)))
let n = 0, pass = 0, fail = 0
const check = (name, cond, detail) => {
  n++
  if (cond) pass++; else fail++
  console.log(`${cond ? 'PASS' : 'FAIL'} [${n}] ${name}${cond ? '' : ' :: ' + JSON.stringify(detail)}`)
}

await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.setInputFiles('input[type=file]', fixture('sample.docx'))
await page.waitForFunction(() => !!window.__kwebEd && (window.__kwebEd.layout?.pages?.length || 0) > 0, null, { timeout: 30000 })
await page.waitForTimeout(800)

const info = await page.evaluate(() => {
  const ed = window.__kwebEd
  const tb = ed.doc.body.find(b => b.type === 'table' && JSON.stringify(b).includes('December 2007'))
  if (!tb) return null
  const pg = ed.layout.pages.find(p => (p.body || []).some(it => it.table === tb))
  if (!pg) return null
  const header = tb.rows[1]
  const lines = (pg.body || []).filter(it => it.kind === 'tableline' && it.table === tb && it.row === header)
  const textOf = (ci) => lines.filter(it => header.cells.indexOf(it.cell) === ci)
    .map(it => ({ text: (it.atoms || []).map(a => a.text || '').join(''), y: it.y }))
  const fri = header.cells.findIndex(c => (c.paras || []).some(p => (p.runs || []).some(r => r.text === 'Fri')))
  const sun = header.cells.findIndex(c => (c.paras || []).some(p => (p.runs || []).some(r => r.text === 'Sun')))
  const titleRun = tb.rows[0].cells[0].paras[0].runs.find(r => r.text === 'December 2007')
  const root = ed.renderer.pageEls[ed.layout.pages.indexOf(pg)]
  // 竖边由数据行（第 2 行）绘制：日历的第 1 行只写了 bottom 横线。
  const rowY = (pg.body || []).find(it => it.kind === 'tablerow' && it.table === tb && it.row === tb.rows[2])
  const vLines = [...root.querySelectorAll('line')].map(l => ({
    x1: +l.getAttribute('x1'), y1: +l.getAttribute('y1'), x2: +l.getAttribute('x2'),
    y2: +l.getAttribute('y2'), w: +l.getAttribute('stroke-width') || 1,
  })).filter(o => o.x1 === o.x2 && o.w >= 3 && o.y1 >= rowY.y - 1 && o.y1 <= rowY.y + rowY.height)
  return {
    titleSize: titleRun && titleRun.size,
    titleColor: titleRun && titleRun.color,
    titleAlign: tb.rows[0].cells[0].paras[0].align,
    valigns: header.cells.map(c => c.valign || null),
    sun: textOf(sun), fri: textOf(fri), rowY: rowY.y, rowH: rowY.height,
    vLines: vLines.map(o => ({ x: o.x1, y1: o.y1, y2: o.y2, w: o.w })),
  }
})
await browser.close()

check('找到 sample.docx 日历表', !!info, null)
if (info) {
  check('标题字号与正文同档 12pt（不再误用 firstRow 22pt）', info.titleSize === 12, info.titleSize)
  check('标题仍保留 firstCol 蓝色与右对齐', info.titleColor === '#365F91' && info.titleAlign === 'right', { color: info.titleColor, align: info.titleAlign })
  check('表头 13 格均已导入 vAlign=bottom', info.valigns.length === 13 && info.valigns.every(v => v === 'bottom'), info.valigns)
  const sun2 = info.sun.find(l => l.text === 'n')
  const fri = info.fri.find(l => l.text === 'Fri')
  check('Fri 与两行标签第二行同基线（垂直贴下）', !!sun2 && !!fri && Math.abs(fri.y - sun2.y) < 0.5, { sun2, fri })
  const xs = [...new Set(info.vLines.map(l => l.x))].sort((a, b) => a - b)
  check('共享竖边已去重（每条边界仅一条线）', info.vLines.length === xs.length && xs.length >= 4,
    { count: info.vLines.length, xs, lines: info.vLines })
  check('边框宽度保持 4px（未叠成 8px）', info.vLines.every(l => l.w === 4), info.vLines.map(l => l.w))
  check('无页面错误', errs.length === 0, errs)
}
console.log(`RESULT ${pass}/${n} passed`)
process.exit(fail ? 1 : 0)
