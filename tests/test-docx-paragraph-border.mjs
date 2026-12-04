import { exe, BASE_URL, fixture } from './_env.mjs'
import { chromium } from 'playwright-core'

// sample.docx 标题样式带蓝色下边框：边框应位于标题墨迹下方，并保留 w:space=4pt。
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } })
const errs = []
page.on('pageerror', e => errs.push(String(e)))
await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.setInputFiles('input[type=file]', fixture('sample.docx'))
await page.waitForFunction(() => !!window.__kwebEd && window.__kwebEd.layout.pages.length > 0, null, { timeout: 30000 })
await page.waitForTimeout(800)

const data = await page.evaluate(() => {
  const ed = window.__kwebEd
  const body = ed.layout.pages[0].body || []
  const decor = body.find(it => it.kind === 'parabg' && it.borders?.bottom?.color === '#4F81BD')
  const titleLines = body.filter(it => it.kind === 'line' && it.para === decor?.para)
  const titlePid = decor?.para?.uid
  const firstBodyLine = body.find(it => it.kind === 'line' && it.para?.uid !== titlePid)
  const svg = document.querySelector('.canvas-unit svg')
  const line = svg && [...svg.querySelectorAll('line')]
    .find(el => el.getAttribute('stroke')?.toLowerCase() === '#4f81bd')
  return {
    decor: decor && { y: decor.y, h: decor.h, w: decor.w, border: decor.borders.bottom },
    titleBaselines: titleLines.map(it => it.y + (it.textDy || 0)),
    firstBodyBaseline: firstBodyLine?.y + (firstBodyLine?.textDy || 0),
    line: line && { y: +line.getAttribute('y1'), x1: +line.getAttribute('x1'), x2: +line.getAttribute('x2'), w: +line.getAttribute('stroke-width') },
  }
})

let pass = 0, fail = 0
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra) } else { fail++; console.log('FAIL', name, extra) } }
ok('标题下边框装饰盒存在', !!data.decor, JSON.stringify(data.decor))
ok('下边框位于标题文字墨迹下方', data.line && Math.max(...data.titleBaselines) < data.line.y - 4,
  JSON.stringify({ baselines: data.titleBaselines, lineY: data.line?.y }))
ok('下边框位于正文首行上方', data.line && data.line.y < data.firstBodyBaseline - 8,
  JSON.stringify({ lineY: data.line?.y, bodyY: data.firstBodyBaseline }))
ok('下边框保留 4pt 间距', data.decor && data.line &&
  Math.abs(data.line.y - (data.decor.y + data.decor.h + data.decor.border.space - data.line.w / 2)) < 0.05,
  JSON.stringify({ decor: data.decor, line: data.line }))
ok('下边框覆盖版心宽度', data.decor && data.line &&
  Math.abs(data.line.x1 - 96) < 0.1 && Math.abs((data.line.x2 - data.line.x1) - data.decor.w) < 0.1,
  JSON.stringify({ decor: data.decor, line: data.line }))
ok('无页面 JS 错误', errs.length === 0, JSON.stringify(errs))

await browser.close()
console.log(`\nRESULT ${pass} pass / ${fail} fail`)
process.exit(fail ? 1 : 0)
