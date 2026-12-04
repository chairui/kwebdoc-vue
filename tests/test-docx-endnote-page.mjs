import { exe, BASE_URL, fixture } from './_env.mjs'
// 尾注（endnoteReference）留在文末独立一页，
// 内容是「短分隔线 + 上标 i + 三行正文」。旧实现导入了 en2 内容却没有排版/渲染它。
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
await page.waitForTimeout(1000)

const d = await page.evaluate(() => {
  const ed = window.__kwebEd
  const pages = ed.layout.pages
  const last = pages[pages.length - 1]
  const lines = (last.endnotes || []).flatMap(e => e.lines).map(l => ({
    text: (l.atoms || []).map(a => a.text).join(''),
    x0: l.atoms[0]?.x,
  }))
  const mark = [...document.querySelectorAll('svg text[data-fnref]')]
    .filter(t => t.textContent === 'i')
    .map(t => ({ x: +t.getAttribute('x'), y: +t.getAttribute('y'), size: +t.getAttribute('font-size') }))
  const separators = [...document.querySelectorAll('svg line')]
    .filter(l => Math.abs((+l.getAttribute('x2') || 0) - (+l.getAttribute('x1') || 0) - (last.endnoteSepW || 0)) < 1)
    .length
  return {
    pageCount: pages.length,
    last: { pageNo: last.pageNo, isEndnotePage: !!last.isEndnotePage, bodyLines: (last.body || []).filter(x => x.kind === 'line').length,
      sepW: last.endnoteSepW, bodyTop: last.bodyTop, left: last.margins?.left, lineCount: lines.length },
    en2: (ed.doc.footnotes || {}).en2?.runs?.map(r => ({ t: r.t, mark: r.mark, kind: r.kind, text: (r.text || '').slice(0, 30) })) || null,
    lines, mark, separators,
    otherPagesWithEn: pages.slice(0, -1).filter(pg => (pg.footnotes || []).some(f => f.fid === 'en2')).length,
  }
})

check('文末多出独立尾注页', d.last.isEndnotePage === true && d.last.bodyLines === 0, d.last)
check('尾注页页码连续', d.last.pageNo === d.pageCount, { pageNo: d.last.pageNo, count: d.pageCount })
check('尾注 en2 内容已导入', d.en2 && d.en2.some(r => /Endnotes are typically/.test(r.text || '')), d.en2)
check('尾注正文排版为三行', d.last.lineCount === 3 && d.lines.length === 3, d.lines)
check('第一行断在 ebook', /into ebook\s*$/.test(d.lines[0]?.text || ''), d.lines[0])
check('第二行断在 position', /current position\s*$/.test(d.lines[1]?.text || ''), d.lines[1])
check('第三行为 after reading the note.', /^after reading the note\.$/.test((d.lines[2]?.text || '').trim()), d.lines[2])
check('首行继承 Normal 的 28.8px 缩进', Math.abs((d.lines[0]?.x0 ?? 0) - ((d.last.left ?? 96) + 28.8)) < 0.1, d.lines[0])
check('后续行回到版心左缘', Math.abs((d.lines[1]?.x0 ?? 0) - (d.last.left ?? 96)) < 0.1, d.lines[1])
check('上标 i 已渲染', d.mark.some(m => m.x >= 0 && m.y > 0), d.mark)
check('尾注分隔线已绘制', d.separators > 0, d.separators)
check('尾注不混入前面页脚注', d.otherPagesWithEn === 0, d.otherPagesWithEn)
check('无运行时错误', errs.length === 0, errs.slice(0, 3))

await browser.close()
console.log(`\n=== ${pass} passed, ${fail} failed ===`)
process.exit(fail ? 1 : 0)
