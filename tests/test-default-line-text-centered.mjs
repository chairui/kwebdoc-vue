// 默认空白文档行输入文字垂直居中（对齐 kdocs 实测）：
//   kdocs 截图里「文字墨迹中心」与「光标中心」重合，都落在行盒顶 + 1.03em。
//   旧实现 baseline = 行盒顶 + 自然 ascent，文字贴行盒顶，墨迹中心比光标中心高约 0.55em。
// 空白文档与导入文档使用相同的正文行垂直居中口径。
import { chromium } from 'playwright-core'
import { CHROMIUM_PATH, BASE_URL } from './_env.mjs'

const browser = await chromium.launch({ executablePath: CHROMIUM_PATH })
const page = await browser.newPage({ viewport: { width: 1668, height: 900 }, deviceScaleFactor: 1 })
const errors = []
page.on('pageerror', e => errors.push(String(e)))
let pass = 0, fail = 0
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('PASS', name, extra) }
  else { fail++; console.log('FAIL', name, extra) }
}
try {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => !!window.__kwebEd && window.__kwebEd.layout?.pages?.length > 0, null, { timeout: 30000 })
  await page.waitForTimeout(300)

  // 在空白文档首行输入文字
  await page.evaluate(() => window.__kwebEd.typeText('中文测试内容 123'))
  await page.waitForTimeout(400)

  const data = await page.evaluate(() => {
    const ed = window.__kwebEd
    const line = ed.layout.pages[0].body.find(i => i.kind === 'line')
    const svg = Array.from(document.querySelectorAll('svg')).find(s => s.querySelector('line.kcaret'))
    const caret = svg && svg.querySelector('line.kcaret')
    const cr = caret && caret.getBoundingClientRect()
    const sr = svg && svg.getBoundingClientRect()
    // 用 canvas 实测文字墨迹（对齐 SVG <text> 的字体/字号）
    const sample = line.atoms.filter(a => a.run && a.run.t === 'text' && (a.text || '').trim())
      .map(a => a.text).join('')
    const fontPx = 14
    const cv = document.createElement('canvas')
    const ctx = cv.getContext('2d')
    ctx.font = fontPx + 'px sans-serif'
    const m = ctx.measureText(sample || '中')
    const inkAsc = m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxAscent : fontPx * 0.88
    const inkDesc = m.actualBoundingBoxDescent > 0 ? m.actualBoundingBoxDescent : fontPx * 0.12
    // 文字墨迹中心（svg 局部坐标）= baseline(item.y) + textDy − (inkAsc − inkDesc)/2
    const inkMid = (inkAsc - inkDesc) / 2
    const inkCenterSvg = line.y + (line.textDy || 0) - inkMid
    // 光标中心（svg 局部坐标）
    const caretCenterSvg = cr ? ((cr.top + cr.bottom) / 2 - sr.top) : null
    return {
      textDy: line.textDy || 0,
      asc: line.asc,
      y: line.y,
      height: line.height,
      hasText: line.atoms.some(a => (a.text || '').includes('中')) && line.atoms.some(a => (a.text || '').includes('文')),
      inkCenterSvg, caretCenterSvg, inkAsc, inkDesc, fontPx, sample,
    }
  })

  ok('文字已输入且行带 textDy', data.hasText && data.textDy > 0, `textDy=${data.textDy.toFixed(2)}`)
  ok('光标中心在行盒顶 + 1.03em', Math.abs(data.caretCenterSvg - ((data.y - data.asc) + data.fontPx * 1.03)) <= 2,
    `caret=${data.caretCenterSvg.toFixed(1)} target=${((data.y - data.asc) + data.fontPx * 1.03).toFixed(1)}`)
  ok('文字墨迹中心与光标中心对齐（≤1.5px）',
    data.caretCenterSvg !== null && Math.abs(data.inkCenterSvg - data.caretCenterSvg) <= 1.5,
    `ink=${data.inkCenterSvg.toFixed(1)} caret=${(data.caretCenterSvg || 0).toFixed(1)} diff=${Math.abs(data.inkCenterSvg - (data.caretCenterSvg || 0)).toFixed(1)}`)
  await page.goto(BASE_URL.split('#')[0] + '#/editor?sample=1', { waitUntil: 'networkidle' })
  await page.waitForFunction(() => !!window.__kwebEd && window.__kwebEd.layout?.pages?.length > 1, null, { timeout: 120000 })
  const imported = await page.evaluate(() => {
    // 首字下沉使用 w:framePr 的独立基线，不参与普通正文的 1.03em 居中口径。
    const lines = window.__kwebEd.layout.pages.flatMap(p => p.body).filter(i => i.kind === 'line' && i.atoms.length && !i.para?.dropCap)
    return { count: lines.length, centered: lines.filter(l => (l.textDy || 0) > 0).length }
  })
  ok('导入文档正文行同样垂直居中', imported.count > 0 && imported.centered === imported.count,
    `centered=${imported.centered}/${imported.count}`)
  ok('无页面 JS 错误', errors.length === 0, errors.join(' | '))
} finally {
  await browser.close()
}
console.log(`RESULT ${pass}/${pass + fail} passed`)
if (fail) process.exit(1)
