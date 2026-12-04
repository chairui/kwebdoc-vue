import { exe, BASE_URL, fixture } from './_env.mjs'
// 页面底部脚注区（Footnotes & Endnotes 段的 w:footnoteReference id=2）。
// kdocs 实测：短分隔线约版心 1/3；脚注正文前是黑色小号上标 ¹；正文 10pt 无衬线、
// 三行断行分别以 "in ebooks, a" / "This" / "calibre." 结尾，占满版心宽。
// 旧实现：w:footnoteRef 丢失（无上标）、所有 atom 的 x 都写成 m.left+18（文字重叠）、
// 字号沿用正文 12pt 且字体回落宋体（断行比 kdocs 早一个词）、分隔线固定 140px。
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
  const pg = ed.layout.pages.find(p => (p.footnotes || []).some(f => f.fid === 'fn2'))
  const fn = pg?.footnotes.find(f => f.fid === 'fn2')
  const runs = ed.doc.footnotes['fn2'].runs
  const lines = (fn?.lines || []).map(l => ({
    text: (l.atoms || []).map(a => a.text).join(''),
    xs: (l.atoms || []).map(a => Math.round((a.x ?? -1) * 10) / 10),
    sizes: (l.atoms || []).map(a => a.run?.size || null),
    fonts: (l.atoms || []).map(a => a.run?.font || null),
  }))
  const marks = [...document.querySelectorAll('svg text[data-fnref]')].map(t => ({
    text: t.textContent, size: t.getAttribute('font-size'),
    fill: t.getAttribute('fill'), x: t.getAttribute('x'),
  }))
  const sep = [...document.querySelectorAll('svg line')].find(l =>
    Math.abs(parseFloat(l.getAttribute('y1') || '0') - parseFloat(l.getAttribute('y2') || '0')) < 0.01 &&
    parseFloat(l.getAttribute('stroke-width') || '0') === 0.8 &&
    Math.abs(parseFloat(l.getAttribute('x2') || '0') - parseFloat(l.getAttribute('x1') || '0')) > 100)
  const pm = pg?.margins || { left: 96, right: 96 }
  const svg = document.querySelector('svg')
  return {
    lines, runs: runs.map(r => ({ t: r.t, size: r.size, font: r.font, mark: r.mark || null, text: (r.text || '').slice(0, 20) })),
    marks, footSepW: pg?.footSepW || null,
    sepW: sep ? parseFloat(sep.getAttribute('x2')) - parseFloat(sep.getAttribute('x1')) : null,
    contentW: (pg?.w || 794) - pm.left - pm.right,
    fontSize: [...document.querySelectorAll('svg text')].find(t => /paged media/.test(t.textContent || ''))?.getAttribute('font-size'),
    svgTextCount: svg?.querySelectorAll('text').length || 0,
  }
})

check('脚注正文导入为 fn2', d.runs.length >= 2 && d.runs.some(r => r.t === 'fnref'), d.runs)
check('脚注正文 run 为 10pt（FootnoteText）', d.runs.every(r => r.size === 10), d.runs)
check('脚注 run 用文档主题字体（Ubuntu），不回落宋体', d.runs.every(r => r.font === 'Ubuntu'), d.runs)
check('脚注自引用上标标记为 1', d.runs.some(r => r.t === 'fnref' && r.mark === '1'), d.runs)
check('脚注区渲染出上标 1（黑色小号）',
  d.marks.some(m => m.text === '1' && parseFloat(m.size) < 10 && (m.fill === '#000000' || m.fill === 'rgb(0,0,0)')), d.marks)
check('脚注正文分为 3 行', d.lines.length === 3, d.lines.map(l => l.text))
check('第一行断在 "in ebooks, a"', d.lines[0]?.text.trim().endsWith('in ebooks, a'), d.lines[0]?.text)
check('第二行断在 "This"', d.lines[1]?.text.trim().endsWith('This'), d.lines[1]?.text)
check('第三行以 "calibre." 结尾', d.lines[2]?.text.trim().endsWith('calibre.'), d.lines[2]?.text)
check('每行 atom 的 x 逐字递增（不再重叠）',
  d.lines.every(l => l.xs.length > 5 && l.xs.every((x, i) => i === 0 || x > l.xs[i - 1])), d.lines.map(l => l.xs.slice(0, 6)))
check('脚注字号 13.33px（10pt）', d.fontSize && Math.abs(parseFloat(d.fontSize) - 13.333) < 0.1, d.fontSize)
check('脚注分隔线约版心 1/3', d.footSepW === Math.round(d.contentW / 3) && d.sepW === d.footSepW,
  { footSepW: d.footSepW, sepW: d.sepW, contentW: d.contentW })
check('无运行时错误', errs.length === 0, errs.slice(0, 3))

await browser.close()
console.log(`\n=== ${pass} passed, ${fail} failed ===`)
process.exit(fail ? 1 : 0)
