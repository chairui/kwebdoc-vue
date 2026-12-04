import { exe, BASE_URL, fixture } from './_env.mjs'
import { chromium } from 'playwright-core'

// 回归：sample.docx 的 Tables 页面与 kdocs 截图对齐（2026-11-30）
// 1) "Tables" 标题在浮动绿色表上方居中（vertAnchor=text 的锚点是本段结束处）
// 2) MediumList2-Accent1：表头白、数据行 band 从第一条数据行起算、
//    firstCol 白、lastCol 随 band，与 kdocs 一致
// 3) 表头因 "City or Town" 折成两行，行高约为数据行的 1.7 倍
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1200, height: 1600 } })
const errs = []
page.on('pageerror', e => errs.push(String(e)))
await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.setInputFiles('input[type=file]', fixture('sample.docx'))
await page.waitForFunction(() => !!window.__kwebEd && window.__kwebEd.layout.pages.length > 0, null, { timeout: 30000 })
await page.waitForTimeout(1200)

const data = await page.evaluate(() => {
  const ed = window.__kwebEd
  let idx = -1
  for (let i = 0; i < ed.layout.pages.length; i++) {
    if ((ed.layout.pages[i].body || []).some(it => it.kind === 'line' && (it.atoms || []).map(a => a.text).join('').trim() === 'Tables')) { idx = i; break }
  }
  if (idx < 0) return { idx }
  const body = ed.layout.pages[idx].body || []
  const title = body.find(it => it.kind === 'line' && (it.atoms || []).map(a => a.text).join('').trim() === 'Tables')
  const rows = body.filter(it => it.kind === 'tablerow')
  const wide = rows.filter(r => (r.drawRects || []).length >= 6)
  // College 表（MediumShading2-Accent5, tblLook=0660）在下一页
  const cpPages = ed.layout.pages
  let cp = -1
  for (let i = 0; i < cpPages.length; i++) {
    if ((cpPages[i].body || []).some(it => it.kind === 'tablerow' && (it.drawRects || []).some(r => r.shade === '#4BACC6'))) { cp = i; break }
  }
  const college = cp < 0 ? [] : cpPages[cp].body.filter(it => it.kind === 'tablerow' && it.y > 600)
    .map(r => ({ h: r.drawRects?.[0]?.h, shades: r.drawRects?.map(x => x.shade ?? null) }))
  return {
    idx,
    title: { y: title?.y, x0: title?.x0 },
    floatTopY: rows[0]?.y,
    head: { y: wide[0]?.y, h: wide[0]?.drawRects?.[0]?.h, shades: wide[0]?.drawRects?.map(r => r.shade) },
    data0: { shades: wide[1]?.drawRects?.map(r => r.shade), h: wide[1]?.drawRects?.[0]?.h },
    data1: { shades: wide[2]?.drawRects?.map(r => r.shade) },
    data2: { shades: wide[3]?.drawRects?.map(r => r.shade) },
    last: { shades: wide[5]?.drawRects?.map(r => r.shade) },
    college,
  }
})

let pass = 0, fail = 0
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra) } else { fail++; console.log('FAIL', name, extra) } }
ok('Tables 页面存在', data.idx >= 0, JSON.stringify(data.idx))
ok('Tables 标题在浮动表上方', data.title?.y < data.floatTopY, JSON.stringify({ titleY: data.title?.y, floatY: data.floatTopY }))
ok('浮动表锚定在标题之后（间距小于一行文字）', data.floatTopY - data.title?.y < 40, JSON.stringify({ titleY: data.title?.y, floatY: data.floatTopY }))
ok('表头行全白（firstRow 显式 FFFFFF 覆盖横带）', data.head?.shades?.every(s => s === '#FFFFFF'), JSON.stringify(data.head?.shades))
ok('数据行0：首列白、其余浅蓝（band1 从首条数据行起）',
  data.data0?.shades?.[0] === '#FFFFFF' && data.data0?.shades?.slice(1).every(s => s === '#D3DFEE'), JSON.stringify(data.data0?.shades))
ok('数据行0最后一列随横带为浅蓝（lastCol 不额外盖白）', data.data0?.shades?.[5] === '#D3DFEE', JSON.stringify(data.data0?.shades))
ok('数据行1为白色（band2 无底色，末列保留 lastCol 白）',
  data.data1?.shades?.slice(1).every(s => s === null || s === '#FFFFFF'), JSON.stringify(data.data1?.shades))
ok('数据行2恢复浅蓝（band1）', data.data2?.shades?.slice(1).every(s => s === '#D3DFEE'), JSON.stringify(data.data2?.shades))
// tblLook=04A0 未启用 lastRow，最后一行 Point E 随 band1 为浅蓝
// （kdocs 截图实测表格在 y=762 结束，y=780 的白是表外空白）
ok('最后一行随 band 为浅蓝（lastRow 未启用）', data.last?.shades?.slice(1).every(s => s === '#D3DFEE'), JSON.stringify(data.last?.shades))
// 行高口径：字号 × 1.3 × 行数，表头两行恰好是单行数据行的 2 倍
ok('表头行高为数据行的 2 倍（两行文字撑开，无额外 padding）',
  Math.abs(data.head?.h - data.data0?.h * 2) < 0.5, JSON.stringify({ headH: data.head?.h, dataH: data.data0?.h }))
// College 表 tblLook=0660：只启用 firstRow+lastRow，禁横/纵带与首末列
ok('College 表存在 8 行', data.college?.length === 8, JSON.stringify(data.college?.length))
ok('College 表头青色、数据行白（首列/末列无青色、无交替灰带）',
  data.college?.[0]?.shades?.every(s => s === '#4BACC6')
  && data.college?.slice(1).every(r => r.shades.every(s => s === null || s === '#FFFFFF')),
  JSON.stringify(data.college?.map(r => r.shades)))
ok('College 表行高 = 字号×1.3×行数（表头 41.6、段组/单行 20.8、双行数据 41.6）',
  Math.abs(data.college?.[0]?.h - 41.6) < 0.5
  && Math.abs(data.college?.[1]?.h - 20.8) < 0.5
  && Math.abs(data.college?.[2]?.h - 41.6) < 0.5,
  JSON.stringify(data.college?.map(r => r.h)))
ok('无页面 JS 错误', errs.length === 0, JSON.stringify(errs))

await browser.close()
console.log(`\nRESULT ${pass} pass / ${fail} fail`)
process.exit(fail ? 1 : 0)
