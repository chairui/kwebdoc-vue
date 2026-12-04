// 默认空白文档光标垂直位置回归（对齐 kdocs 实测）：
//   A4 上边距线 y=96（页内），14px 五号字；
//   kdocs 光标顶 = 边距线 + 2.5px，高约 1.7em（≈23.8px）。
// 旧实现锚到文字基线（基线 = 行盒顶 + asc≈12px）并以 1.05em 上伸，
//   光标顶落在边距线上方约 4.8px —— 与 kdocs 方向相反。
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
  const data = await page.evaluate(() => {
    const ed = window.__kwebEd
    const pg = ed.layout.pages[0]
    const svg = Array.from(document.querySelectorAll('svg')).find(s => s.querySelector('line.kcaret'))
    const c = svg && svg.querySelector('line.kcaret')
    const r = c && c.getBoundingClientRect()
    const sr = svg && svg.getBoundingClientRect()
    return {
      pageTop: sr && sr.top,
      marginTop: ed.layout.pages[0]?.body?.[0]?.y, // 仅作存在性检查
      caretTop: r && r.top, caretBottom: r && r.bottom, caretH: r && r.height,
      lineY: pg?.body?.[0]?.y, lineAsc: pg?.body?.[0]?.asc,
      docPageMarginTop: 96,
    }
  })
  const boxTop = data.pageTop + 96
  const offset = data.caretTop - boxTop
  ok('光标顶端落在上边距线下方', offset >= 1 && offset <= 4, `offset=${offset.toFixed(1)}px`)
  ok('光标高度约 1.7em（14px → 23.8px）', data.caretH >= 22 && data.caretH <= 25, `h=${data.caretH.toFixed(1)}px`)
  ok('光标底端超过上边距线 20px 以上', data.caretBottom - boxTop >= 20, `bottom=${(data.caretBottom - boxTop).toFixed(1)}px`)
  ok('无页面 JS 错误', errors.length === 0, errors.join(' | '))
} finally {
  await browser.close()
}
console.log(`RESULT ${pass}/${pass + fail} passed`)
if (fail) process.exit(1)
