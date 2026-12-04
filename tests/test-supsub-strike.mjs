// 回归：上标/下标渲染 + 删除线细线（不叠加 CSS line-through）
import { exe, BASE_URL, fixture } from './_env.mjs'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1100, height: 820 } })
await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.setInputFiles('input[type=file]', fixture('sample.docx'))
await page.waitForTimeout(3000)

const d = await page.evaluate(() => {
  const ed = window.__kwebEd
  const va = []
  for (const b of ed.doc.body) {
    for (const r of (b.runs || [])) if (r.vertAlign) va.push({ text: r.text, va: r.vertAlign, size: r.size })
  }
  // 渲染层：上下标 text 的 font-size 小于正文，且 y 有抬升/下沉
  const texts = [...document.querySelectorAll('svg text')]
  const superText = texts.find(t => t.textContent === 'script' && parseFloat(t.getAttribute('font-size') || '99') < 14 && parseFloat(t.getAttribute('y') || '0') > 0)
  const smallTexts = texts.filter(t => parseFloat(t.getAttribute('font-size') || '99') < 14 && (t.getAttribute('font-size') || '').includes('px'))
  // 删除线：不能有 text-decoration 含 line-through
  const strikeCss = texts.filter(t => (t.getAttribute('text-decoration') || '').includes('line-through')).length
  const strikeLines = [...document.querySelectorAll('svg line')].filter(l => l.getAttribute('stroke-width') === '1').length
  return { va, superFont: superText?.getAttribute('font-size'), smallCount: smallTexts.length, strikeCss, strikeLines }
})

let pass = 0, fail = 0
const check = (n, ok, d) => { if (ok) { pass++; console.log('  PASS', n) } else { fail++; console.log('  FAIL', n, JSON.stringify(d)) } }
check('导入了上标/下标 run', d.va.length >= 2 && d.va.some(v => v.va === 'super') && d.va.some(v => v.va === 'sub'), d.va)
check('上下标 run 字号 < 正文 16pt', d.va.every(v => v.size < 16), d.va)
check('上下标以缩小字号渲染', d.smallCount >= 2, d)
check('删除线不叠加 CSS line-through', d.strikeCss === 0, { strikeCss: d.strikeCss })
check('删除线由 SVG 细线绘制', d.strikeLines > 0, { strikeLines: d.strikeLines })

console.log(`\n上标下标/删除线回归 ${pass}/${pass + fail}`)
await browser.close()
process.exit(fail ? 1 : 0)
