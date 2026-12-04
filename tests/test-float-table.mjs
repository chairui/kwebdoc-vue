// 回归：w:tblpPr 浮动表格（文字环绕）的导入与排版。
// kdocs 对带 w:tblpPr 的表格不做块级顺序排版，而是锚定段落、文字从表格右侧绕排。
// 断言：导入器标记 float、排版注册绕排体、锚点段与后续段从表格右缘起排、
//       表格下方正文恢复整行，且普通块级表格不受影响。
import { exe, BASE_URL } from './_env.mjs'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
const errs = []
page.on('pageerror', e => errs.push(String(e)))
await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.waitForFunction(() => !!window.__kwebEd, null, { timeout: 15000 })
await page.waitForTimeout(300)

let pass = 0, fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name, extra) }
  else { fail++; console.log('FAIL', name, extra) }
}

// 构造带浮动表格的文档：段落 → 浮动表格 → 后续段落
const probe = await page.evaluate(() => {
  const ed = window.__kwebEd
  const p = (text) => ({ type: 'p', runs: [{ t: 'text', text }] })
  const cell = (text) => ({ paras: [p(text)] })
  const doc = {
    title: 'float-table',
    body: [
      p('Tables'),
      {
        type: 'table', colWidths: [120, 100],
        float: { wrap: 'square', vertAnchor: 'text', horzAnchor: 'column',
          tblpX: 0, tblpY: 0, rightFromText: 15 },
        rows: [
          { cells: [cell('ITEM'), cell('NEEDED')] },
          { cells: [cell('Books'), cell('1')] },
          { cells: [cell('Pens'), cell('3')] },
        ],
      },
      p('Tables in Word can vary from the extremely simple'),
      // 空行把末段推到浮动表格下缘之外，验证「表格下方恢复整行宽」
      p(''), p(''), p(''), p(''),
      p('After the table the paragraph should use full width'),
    ],
  }
  ed.loadDoc(doc)
  const pg = ed.layout.pages[0]
  const floats = pg._floats || []
  const fl = floats.find(f => f.kind === 'floattable')
  const lines = (pg.body || []).filter(x => (x.kind === 'line' || x.kind === 'tableline') && x.atoms && x.atoms.length)
  const fullText = (x) => (x.atoms || []).map(a => a.text || '').join('')
  const find = (text) => lines.find(x => fullText(x).includes(text))
  const atomX = (x) => x && x.atoms[0] ? Math.round(x.atoms[0].x) : null
  return {
    floatMarked: !!(ed.doc.body[1] && ed.doc.body[1].float),
    floatCount: floats.length,
    fl: fl ? { x: Math.round(fl.x), y: Math.round(fl.y), w: Math.round(fl.w), h: Math.round(fl.h), gap: fl.gap } : null,
    floatRows: (pg.body || []).filter(x => x.kind === 'tablerow' && x.table === ed.doc.body[1]).length,
    titleX: atomX(find('Tables')),
    bodyX: atomX(find('Tables in Word')),
    afterX: atomX(find('use full width')),  // 表格结束后恢复整行的那一行
  }
})

ok('导入文档模型保留 float 标记', probe.floatMarked)
ok('排版注册 floattable 绕排体', probe.floatCount === 1 && !!probe.fl, JSON.stringify(probe.fl))
ok('浮动表格行已落位（3 行）', probe.floatRows === 3, `rows=${probe.floatRows}`)
ok('表格从版心左缘起排', probe.fl && probe.fl.x === 120, `x=${probe.fl && probe.fl.x}`)
const tableRight = probe.fl ? probe.fl.x + probe.fl.w : 0
// kdocs 实测：w:tblpPr 的 vertAnchor="text" 锚点是「锚点段结束处」，
// 所以标题独占表格上方（整行居中/左对齐），从下一段才开始绕排。
ok('锚点段独占表格上方（不绕排）', probe.titleX !== null && probe.titleX < tableRight,
  `titleX=${probe.titleX} tableRight=${tableRight}`)
ok('后续段避开表格', probe.bodyX !== null && probe.bodyX >= tableRight,
  `bodyX=${probe.bodyX}`)
ok('表格下方正文恢复整行宽', probe.afterX !== null && probe.afterX < tableRight,
  `afterX=${probe.afterX}`)
ok('绕排间距来自 rightFromText', probe.fl && Math.abs(probe.fl.gap - 15) < 0.01, `gap=${probe.fl && probe.fl.gap}`)
ok('无页面错误', errs.length === 0, errs.join(' | '))

console.log(`RESULT ${pass}/${pass + fail}`)
await browser.close()
process.exit(fail ? 1 : 0)
