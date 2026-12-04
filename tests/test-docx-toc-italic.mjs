import { exe, BASE_URL, fixture } from './_env.mjs'
// 目录里 Inline formatting / Fun with fonts / Paragraph level
// formatting 三项（TOC2）是斜体。根因：applyParaStyle() 只把样式的 bold 套到 run，
// 漏了 italic；而 TOC2 样式定义了 w:i，TOC1 定义的是 w:b。
// 同时校验：正文标题 "Paragraph level formatting" 显式 w:i val=0，不能被样式斜体覆盖。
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
  const names = ['Demonstration of DOCX support in calibre', 'Text Formatting', 'Inline formatting', 'Fun with fonts', 'Paragraph level formatting', 'Tables']
  const toc = {}
  for (const name of names) {
    const pa = ed.doc.body.find(b => b.tocAnchor && b.runs?.some(r => r.text === name))
    toc[name] = pa ? { bold: !!pa.runs[0].bold, italic: !!pa.runs[0].italic } : null
  }
  const heading = ed.doc.body.find(b => !b.tocAnchor && b.runs?.some(r => r.text === 'Paragraph level formatting'))
  const svgStyles = {}
  for (const name of ['Inline formatting', 'Fun with fonts', 'Paragraph level formatting', 'Text Formatting', 'Tables']) {
    // 目录文字与页码样式统一后会被合并到同一个 text 节点（如 "Inline formatting2"）
    const t = [...document.querySelectorAll('svg text[data-toc]')].find(x => (x.textContent || '').startsWith(name))
    svgStyles[name] = t ? { fs: t.getAttribute('font-style'), fw: t.getAttribute('font-weight') } : null
  }
  return { toc, heading: heading ? { italic: !!heading.runs[0].italic, bold: !!heading.runs[0].bold, explicit: !!heading.runs[0]._iExplicit } : null, svgStyles }
})

const t2 = ['Inline formatting', 'Fun with fonts', 'Paragraph level formatting']
check('TOC2 三项 run 解析为斜体', t2.every(k => d.toc[k]?.italic === true), d.toc)
check('TOC2 三项不是粗体', t2.every(k => d.toc[k]?.bold === false), d.toc)
check('TOC1 三项保持粗体', ['Demonstration of DOCX support in calibre', 'Text Formatting', 'Tables'].every(k => d.toc[k]?.bold === true), d.toc)
check('TOC1 三项不是斜体', ['Demonstration of DOCX support in calibre', 'Text Formatting', 'Tables'].every(k => d.toc[k]?.italic === false), d.toc)
check('TOC2 三项 SVG 渲染为 font-style=italic', t2.every(k => d.svgStyles[k]?.fs === 'italic'), d.svgStyles)
check('TOC1 三项 SVG 未标斜体', ['Text Formatting', 'Tables'].every(k => d.svgStyles[k]?.fs !== 'italic'), d.svgStyles)
check('正文标题显式 w:i val=0 保留非斜体', d.heading && d.heading.italic === false && d.heading.explicit === true, d.heading)
check('无运行时错误', errs.length === 0, errs.slice(0, 3))

await browser.close()
console.log(`\n=== ${pass} passed, ${fail} failed ===`)
process.exit(fail ? 1 : 0)
