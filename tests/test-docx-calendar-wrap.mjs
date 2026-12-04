import { exe, BASE_URL, fixture } from './_env.mjs'
// sample.docx 的 December 2007 日历表逐格对照 kdocs：
// Calendar3 继承 Normal 的 w:ind/@w:firstLine=432tw≈28.8px，kdocs 会在单元格里
// 真正扣掉这段首行缩进，于是 Sun/Mon/Tue/Wed/Thu/Sat 折成两行，Fri 仍单行；
// 两位日期（10/16/30）宽度小于扣除缩进后的可用宽，保持单行。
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
await page.waitForTimeout(800)

const info = await page.evaluate(() => {
  const ed = window.__kwebEd
  const tb = ed.doc.body.find(b => b.type === 'table' && JSON.stringify(b).includes('December 2007'))
  if (!tb) return null
  const pg = ed.layout.pages.find(p => (p.body || []).some(it => it.table === tb))
  if (!pg) return null
  const linesOf = (rowIdx) => {
    const out = new Map()
    for (const it of pg.body || []) {
      if (it.kind !== 'tableline' || it.table !== tb || it.row !== tb.rows[rowIdx]) continue
      const ci = tb.rows[rowIdx].cells.indexOf(it.cell)
      if (ci < 0) continue
      const text = (it.atoms || []).map(a => a.text || '').join('')
      if (!out.has(ci)) out.set(ci, [])
      out.get(ci).push({ text, x: it.x0, y: it.y })
    }
    return out
  }
  const header = linesOf(1)
  const title = linesOf(0).get(0) || []
  const day = linesOf(6).get(2) || [] // 第四行 Tuesday：10
  return {
    header: [...header.entries()].filter(([ci]) => [0, 2, 4, 6, 8, 10, 12].includes(ci))
      .map(([ci, lines]) => ({ ci, lines: lines.map(l => l.text) })),
    title: title.map(l => l.text),
    day10: day.map(l => l.text),
    colWidths: tb.colWidths,
  }
})

check('找到 December 2007 日历表', !!info, null)
if (info) {
  const expected = { 0: ['Su', 'n'], 2: ['Mo', 'n'], 4: ['Tu', 'e'], 6: ['W', 'ed'], 8: ['Th', 'u'], 10: ['Fri'], 12: ['Sa', 't'] }
  const got = Object.fromEntries(info.header.map(x => [x.ci, x.lines]))
  for (const [ci, want] of Object.entries(expected)) {
    check(`星期格 ${ci} 折行 ${want.join('/')}`, JSON.stringify(got[+ci] || []) === JSON.stringify(want), { ci, got: got[+ci], want })
  }
  check('标题 December 2007 单行', info.title.length === 1 && info.title[0] === 'December 2007', info.title)
  check('两位数 10 不折行（kdocs 口径）', info.day10.length === 1 && info.day10[0] === '10', info.day10)
}
check('无页面错误', errs.length === 0, errs)

console.log(JSON.stringify(info))
console.log(results.join('\n'))
await browser.close()
process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0)
