import { exe, BASE_URL, fixture } from './_env.mjs'
// sample.docx 的嵌套表格（One/Two/Three/Four）逐边对照 kdocs：
// 1) 内表宽度取 tblGrid 绝对列宽，而不是 tblW pct 再钳 50%；
// 2) vMerge 起始格跨两行绘制，左列不出现中间横线，One/Three 都落在边框内；
// 3) 内表在外层单元格内水平居中，且行高不超过外层格；
// 4) w:tblPr/w:jc=center 的整表（嵌套表所在表、日历表）在版心内水平居中。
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
await page.setInputFiles('input[type=file]', fixture('sample.docx'))
await page.waitForFunction(() => !!window.__kwebEd && (window.__kwebEd.layout?.pages?.length || 0) > 0, null, { timeout: 30000 })
await page.waitForTimeout(1000)

const info = await page.evaluate(() => {
  const ed = window.__kwebEd
  let hit = null
  for (let pi = 0; pi < ed.layout.pages.length && !hit; pi++) {
    for (const item of ed.layout.pages[pi].body || []) {
      if (item.kind === 'tablerow' && (item.drawRects || []).some(dr => dr.cell?.nestedTables?.length)) {
        hit = { pi, item }; break
      }
    }
  }
  if (!hit) return null
  const { pi, item } = hit
  const dr = item.drawRects.find(d => d.cell?.nestedTables?.length)
  const tb = dr.cell.nestedTables[0]
  const root = ed.renderer.pageEls[pi]
  const num = (s, i = 0) => parseFloat((s || '0').split(/\s+/)[i]) || 0
  const lines = [...root.querySelectorAll('line')].map(l => ({
    x1: num(l.getAttribute('x1')), y1: num(l.getAttribute('y1')),
    x2: num(l.getAttribute('x2')), y2: num(l.getAttribute('y2')),
  }))
  const y0 = item.y, y1 = y0 + item.height
  // 竖边可能被拆成多段（不同行的单元格各画各的），按 1px 内聚簇后累计长度。
  const cluster = (vals) => {
    const out = []
    for (const v of [...new Set(vals.map(v => Math.round(v * 10) / 10))].sort((a, b) => a - b)) {
      const last = out[out.length - 1]
      if (last && v - last.last <= 1.2) { last.vals.push(v); last.last = v }
      else out.push({ vals: [v], last: v })
    }
    return out.map(g => g.vals.reduce((a, b) => a + b, 0) / g.vals.length)
  }
  const vSegs = lines.filter(l => Math.abs(l.x1 - l.x2) < 0.2 && (l.y2 - l.y1) > 15 &&
    l.y1 >= y0 - 1 && l.y2 <= y1 + 1)
  const vLines = cluster(vSegs.map(l => l.x1)).filter(x => {
    const len = vSegs.filter(l => Math.abs(l.x1 - x) <= 1.2).reduce((a, l) => a + (l.y2 - l.y1), 0)
    return len >= item.height * 0.8
  })
  const hLines = cluster(lines.filter(l => Math.abs(l.y1 - l.y2) < 0.2 &&
    l.x1 >= 90 && l.x2 <= 560 && l.y1 >= y0 - 1 && l.y2 <= y1 + 1).map(l => l.y1))
  const texts = [...root.querySelectorAll('text')].filter(t => /^(One|Two|Three|Four)$/.test((t.textContent || '').trim()))
    .map(t => ({ text: t.textContent.trim(), x: num(t.getAttribute('x')), y: num(t.getAttribute('y')) }))
  // 版心内整表对齐：按 table.uid 汇总该页所有 tablerow 的左右边界。
  const pg = ed.layout.pages[pi]
  const groups = new Map()
  for (const row of pg.body || []) {
    if (row.kind !== 'tablerow' || row.table?.align !== 'center') continue
    const g = groups.get(row.table.uid) || { uid: row.table.uid, minX: Infinity, maxX: -Infinity }
    for (const r of row.drawRects || []) {
      g.minX = Math.min(g.minX, r.x); g.maxX = Math.max(g.maxX, r.x + r.w)
    }
    groups.set(row.table.uid, g)
  }
  const contentL = pg.margins.left, contentR = pg.w - pg.margins.right
  const centeredTables = [...groups.values()].map(g => ({
    uid: g.uid, leftGap: +(g.minX - contentL).toFixed(1), rightGap: +(contentR - g.maxX).toFixed(1),
  }))
  return {
    rowY: y0, rowH: item.height, outerX: dr.x, outerW: dr.w,
    outerAlign: item.table?.align || null, centeredTables,
    gridSum: (tb.colWidths || []).reduce((a, b) => a + b, 0),
    widthPct: tb.widthPct || null, nestedRows: (tb.rows || []).length,
    rowSpans: (tb.rows || []).flatMap(r => r.cells || []).map(c => c.rowSpan || 1),
    vLines, hLines, texts, lines,
  }
})

check('找到 sample.docx 嵌套表格', !!info, null)
if (info) {
  check('外层表格导入 w:jc=center', info.outerAlign === 'center', info.outerAlign)
  check('本页两张居中表格左右留白相等', info.centeredTables.length >= 2 &&
    info.centeredTables.every(g => Math.abs(g.leftGap - g.rightGap) <= 2), info.centeredTables)

  const inner = info.vLines.filter(x => x > info.outerX + 2 && x < info.outerX + info.outerW - 2)
  const iL = Math.min(...inner), iR = Math.max(...inner)
  const iW = iR - iL
  check('内表宽度 = tblGrid 绝对列宽（kdocs 174px）', inner.length >= 3 && Math.abs(iW - info.gridSum) <= 2, { inner, iW, gridSum: info.gridSum })
  check('内表水平居中于外层单元格', Math.abs((iL - info.outerX) - (info.outerX + info.outerW - iR)) <= 2, { outerX: info.outerX, outerW: info.outerW, iL, iR })
  check('内表不超出外层单元格', iL >= info.outerX && iR <= info.outerX + info.outerW, { iL, iR, outerX: info.outerX, outerW: info.outerW })

  const div = info.vLines.find(x => x > iL + 20 && x < iR - 20)
  const hLeft = info.hLines.filter(y => info.lines.some(l => Math.abs(l.y1 - l.y2) < 0.2 &&
    Math.abs(l.y1 - y) <= 1.2 && l.x1 >= iL - 1 && l.x2 <= div + 1))
  const hRight = info.hLines.filter(y => info.lines.some(l => Math.abs(l.y1 - l.y2) < 0.2 &&
    Math.abs(l.y1 - y) <= 1.2 && l.x1 >= div - 1 && l.x2 <= iR + 1))
  check('vMerge 左列只有上下边框（无中间横线）', hLeft.length === 2, { hLeft, hRight, iL, div, iR })
  check('右列保留行间分隔线', hRight.length >= 3, { hLeft, hRight })
  check('内表模型保留 rowSpan=2 起始格', info.rowSpans.includes(2), info.rowSpans)

  const t = Object.fromEntries(info.texts.map(x => [x.text, x]))
  const inside = (x) => x && x.x >= iL && x.x <= div && x.y >= info.rowY && x.y <= info.rowY + info.rowH
  check('One / Three 均落在合并单元格内', inside(t.One) && inside(t.Three) && t.One.y < t.Three.y, t)
  check('Two / Four 均落在右列内', t.Two && t.Four && t.Two.x >= div && t.Four.x <= iR, t)
}
check('无页面错误', errs.length === 0, errs)

console.log(JSON.stringify(info && { rowY: info.rowY, rowH: info.rowH, outerX: info.outerX, outerW: info.outerW, outerAlign: info.outerAlign, centeredTables: info.centeredTables, gridSum: info.gridSum, vLines: info.vLines, texts: info.texts }))
console.log(results.join('\n'))
await browser.close()
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0)
