import { exe, BASE_URL, fixture } from './_env.mjs'
// docx 导入：宽于版心 / 负 tblInd / 0 宽细列的复杂合并表，导入后必须完整落在版心内。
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
await page.setInputFiles('input[type=file]', fixture('cloud-form.docx'))
await page.waitForTimeout(2500)

const info = await page.evaluate(() => {
  const ed = window.__kwebEd
  const tb = ed.doc.body.find((b) => b.type === 'table')
  const rows = []
  for (const pg of ed.layout.pages) for (const it of pg.body) if (it.kind === 'tablerow') rows.push(it)
  const lefts = rows.map((r) => (r.drawRects.length ? Math.min(...r.drawRects.map((d) => d.x)) : 99999))
  const rights = rows.map((r) => (r.drawRects.length ? Math.max(...r.drawRects.map((d) => d.x + d.w)) : 0))
  const m = ed.layout.pages[0].margins
  const cw = ed.contentWidth()
  return {
    colSum: tb.colWidths.reduce((a, b) => a + b, 0),
    ind: tb.indLeftPx || 0,
    zeros: tb.colWidths.filter((w) => w === 0).length,
    ncols: tb.colWidths.length,
    rows: tb.rows.length,
    pageLeft: m.left, pageRight: m.left + cw, contentW: cw,
    tableLeft: Math.min(...lefts), tableRight: Math.max(...rights),
    pages: ed.layout.pages.length
  }
})

check('导入生成表格（30 列 / 76 行）', info.ncols === 30 && info.rows === 76, info)
check('负 tblInd 被钳制为 0', info.ind === 0, info)
// kdocs 取证：tblGrid 9579tw≈640px > 版心 582px，kdocs 保留绝对列宽，
// 右缘超出版心约 56px（截图实测），因此「年 月 日」等前导空格定位内容能完整同行。
check('有 tblGrid 的表格保留绝对列宽', info.colSum >= 630 && info.colSum <= 641, info)
check('无 0 宽列（避免 80px 兜底撑宽）', info.zeros === 0, info)
check('表格左缘不越出版心左缘', info.tableLeft >= info.pageLeft - 2, info)
check('表格右缘按 kdocs 可超出版心', info.tableRight > info.pageRight && info.tableRight <= info.pageRight + 60, info)
check('无页面错误', errs.length === 0, errs)

// kdocs 对比：备注列只有 26px，tblCellMar 左右各 7.2px 后内宽 12px，
// 长英文必须逐字符折行，不能像旧实现那样整词溢出到表格外。
const narrow = await page.evaluate(() => {
  const ed = window.__kwebEd
  const m = ed.layout.pages[0].margins
  const xMin = m.left + ed.contentWidth() - 35
  const nodes = [...document.querySelectorAll('svg text')].filter((t) => {
    const x = parseFloat(t.getAttribute('x') || '0')
    return x >= xMin && (t.textContent || '').length === 1
  })
  const chars = nodes.map((t) => t.textContent).join('')
  return { n: nodes.length, chars: chars.slice(0, 80), maxX: Math.max(0, ...nodes.map((t) => parseFloat(t.getAttribute('x') || '0'))), mar: ed.doc.body.find((b) => b.type === 'table')?.cellMar || null }
})
check('docx 表格 cellMar 被保留', narrow.mar && Math.abs(narrow.mar.left - 7.2) < 0.2, narrow)
check('窄列长英文逐字符折行', narrow.n >= 12, narrow)
check('折行后文字未丢失（xxl-job / nacos）', narrow.chars.includes('xxl') && narrow.chars.includes('nacos'), narrow)
check('折行文字起点不越出表格右缘', narrow.maxX <= info.tableRight + 2, narrow)

// 「使用单位（盖章）/ 申请单位（盖章）」下方的「年 月 日」布局
// 用 28 个前导空格 + U+00A0 分隔定位。tblGrid 超宽被压到版心时单元格变窄，
// 「日」会被挤到下一行；kdocs 保留原宽，三字同行。
const dates = await page.evaluate(() => {
  const texts = [...document.querySelectorAll('svg text')]
    .filter(t => /^ {10,}年\u00a0+月\u00a0+日$/.test(t.textContent || ''))
    .map(t => ({ text: t.textContent,
      ys: [...new Set((t.getAttribute('y') || '').split(/\s+/).filter(Boolean))] }))
  return texts
})
const dateOk = dates.length >= 2 && dates.every(d => /年\u00a0+月\u00a0+日$/.test(d.text) && d.ys.length === 1)
check('年月日三字完整同行（不被挤断行）', dateOk, dates.slice(0, 2))

// 均分行按 uniformStep 铺满整行时，垂直对齐偏移不能重复叠加，
// 否则末行「年 月 日」会越出行底边框，看起来落进下一表格。
const dateRows = await page.evaluate(() => {
  const ed = window.__kwebEd
  const out = []
  for (const pg of ed.layout.pages) {
    const rows = new Map()
    for (const it of pg.body) if (it.kind === 'tablerow') rows.set(it.row, it)
    for (const it of pg.body) {
      if (it.kind !== 'tableline') continue
      const text = (it.atoms || []).map(a => a.text).join('')
      if (!/^ {10,}年\u00a0+月\u00a0+日$/.test(text)) continue
      const row = rows.get(it.row)
      out.push({
        text: text.slice(-12),
        y: Math.round(it.y * 100) / 100,
        rowY: row && Math.round(row.y * 100) / 100,
        rowH: row && Math.round(row.height * 100) / 100,
        inside: !!row && it.y >= row.y && it.y <= row.y + row.height - 4,
      })
    }
  }
  return out
})
check('年月日留在所属表格行内（不落入下一表格）', dateRows.length === 4 && dateRows.every(d => d.inside), dateRows)

// 「5、网络资源需求」中 IP 地址 / 勾选项 / 带宽是跨 4 行的
// 垂直合并单元格。旧实现拆页后文字留在首页单元格外、续页只剩空边框，且 NBSP
// 被当作断行点，把「…地址 1 个」的「个」挤到下一行。
const net = await page.evaluate(() => {
  const ed = window.__kwebEd
  const tb = ed.doc.body.find(b => b.type === 'table')
  const rowText = (r) => (r.cells || []).map(c => (c.paras || []).map(p => (p.runs || []).map(x => x.text || '').join('')).join('')).join('')
  const titleIdx = tb.rows.findIndex(r => rowText(r).includes('5、网络资源需求'))
  const startIdx = titleIdx + 1
  const titleRow = tb.rows[titleIdx]
  const startRow = tb.rows[startIdx]
  const checkRows = tb.rows.slice(titleIdx, titleIdx + 5)
  const rowItems = new Map()
  let titlePage = -1, startPage = -1
  ed.layout.pages.forEach((pg, pi) => {
    for (const it of pg.body) {
      if (it.kind !== 'tablerow' || !checkRows.includes(it.row)) continue
      rowItems.set(it.row, { pi, it })
      if (it.row === titleRow) titlePage = pi
      if (it.row === startRow) startPage = pi
    }
  })
  const cell = startRow.cells[1]
  const lines = []
  for (const pg of ed.layout.pages) for (const it of pg.body) {
    if (it.kind === 'tableline' && it.cell === cell) {
      lines.push({ y: Math.round(it.y * 100) / 100, text: (it.atoms || []).map(a => a.text).join('') })
    }
  }
  const startItem = rowItems.get(startRow)
  const merged = startItem && startItem.it.drawRects.find(d => d.colIdx === 2 && d.rowSpan === 4)
  const inside = !!merged && lines.every(l => l.y >= startItem.it.y && l.y <= startItem.it.y + merged.h - 4)
  const rightPages = [1, 2, 3, 4].map(k => (rowItems.get(tb.rows[titleIdx + k]) || {}).pi)
  return {
    titleIdx, startIdx, titlePage, startPage, lines, inside,
    mergedH: merged && Math.round(merged.h * 100) / 100,
    rightPages,
  }
})
check('小节标题与跨行合并块同页', net.titlePage >= 0 && net.titlePage === net.startPage, net)
check('勾选项保持三行且无孤立空格行', net.lines.length === 3 &&
  /互联网公网地址/.test(net.lines[0].text) &&
  /政务外网业务地址/.test(net.lines[1].text) && /个\s*$/.test(net.lines[1].text) &&
  /NAT网关/.test(net.lines[2].text), net.lines)
check('合并单元格文字留在跨行边框内', net.inside, net)
check('右侧四行连续且同页', net.rightPages.length === 4 && net.rightPages.every(p => p === net.startPage), net.rightPages)

// kdocs 三处红框差异：NAT 下划线空格带显式 w:strike=0（不能画出第二条删除线）、
// vMerge 起始格缺失的 bottom 由末行延续格补上（负载均衡/应用实例·月上边框），
// 表格后首段「备注：」不能顶到表格底边。
const details = await page.evaluate(() => {
  const ed = window.__kwebEd
  const tb = ed.doc.body.find(b => b.type === 'table')
  const cell = tb.rows[netStartIdx(tb)].cells[1]
  function netStartIdx(t) {
    return t.rows.findIndex(r => (r.cells || []).some(c => (c.paras || []).some(p => (p.runs || []).some(x => (x.text || '').includes('NAT网关')))))
  }
  const natLine = []
  const underlineSpans = []
  for (const pg of ed.layout.pages) for (const it of pg.body) {
    if (it.kind !== 'tableline' || it.cell !== cell) continue
    const text = (it.atoms || []).map(a => a.text).join('')
    if (!/NAT网关/.test(text)) continue
    natLine.push(it)
    for (const a of it.atoms || []) {
      if (a.run && a.run.underline) underlineSpans.push({ text: a.text, strike: !!a.run.strike })
    }
  }
  // 跨行合并块的 bottom 应来自末行延续格；起始格自身没写 bottom。
  const startRow = tb.rows[netStartIdx(tb)]
  const mergedCell = startRow.cells[1]
  const vMergeBottom = !!(mergedCell.borders && mergedCell.borders.bottom && mergedCell.borders.bottom.color)
  // 表格底边与备注文字顶的间距
  let tableBottom = null, remarkTop = null
  ed.layout.pages.forEach((pg) => {
    // 只在「备注」所在页比较该页表格底边，不能跨页取全局最大值。
    const hasRemark = pg.body.some(it => it.kind === 'line' && /备注/.test((it.atoms || []).map(a => a.text).join('')))
    if (!hasRemark) return
    for (const it of pg.body) {
      if (it.kind === 'tablerow' && it.drawRects && it.drawRects.length) {
        for (const b of it.drawRects) {
          const bottom = it.y + (b.h || it.height)
          if (tableBottom == null || bottom > tableBottom) tableBottom = bottom
        }
      }
      if (it.kind === 'line' && /备注/.test((it.atoms || []).map(a => a.text).join(''))) {
        remarkTop = it.y - (it.asc != null ? it.asc : it.height * 0.82)
      }
    }
  })
  return {
    natCount: natLine.length,
    underlineSpans,
    vMergeBottom,
    tableBottom: Math.round(tableBottom * 100) / 100,
    remarkTop: remarkTop == null ? null : Math.round(remarkTop * 100) / 100,
    gap: remarkTop == null ? null : Math.round((remarkTop - tableBottom) * 100) / 100,
  }
})
check('NAT网关下划线不叠加删除线', details.natCount === 1 && details.underlineSpans.length === 3 &&
  details.underlineSpans.every(s => !s.strike), details)
check('vMerge 合并块补上末行底边框', details.vMergeBottom, details)
check('备注与表格底边保持空白间距', details.gap >= 15 && details.gap <= 40, details)

console.log(JSON.stringify(info))
console.log(results.join('\n'))
await browser.close()
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0)
