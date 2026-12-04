import { exe, BASE_URL, fixture } from './_env.mjs'
import { chromium } from 'playwright-core'

// kdocs「页边距角标」回归（renderLayoutCorner /
// 固定纸张边距角标几何）：
//  - 四个 L 形直角是固定的纸张几何，只由「纸张宽高 + 分节四边页边距」决定：
//      xL = left, xR = pageW - right, yT = top, yB = pageH - bottom（twips/15 → px）
//  - 横臂 24px 向纸外、竖臂 24px 向页内，横竖两臂都固定；
//  - 与页眉/页脚内容、分割线、编辑中增删行完全无关（旧版会跟随分割线，已撤销）；
//  - 不同纸张 / 横竖版 / 页边距变化时，角标随几何自动重算；
//  - 颜色 #e2e2e2（≈kdocs #0D0D0D1F 叠在白纸上）、线宽 1px、pointer-events:none。
// 同时校验展示页对 sample.docx 来源的说明。
// 注：类名 hf-range-guide / 键名 header-*、footer-* 为历史命名，语义已是页边距四角。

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
const near = (a, b) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 0.01

// 从当前编辑器实时读取第 1 页几何 + 8 条角标
const readCorner = () => page.evaluate(() => {
  const ed = window.__kwebEd
  const pages = ed.layout.pages
  const pg = pages[0]
  const g = ed.renderer.pageEls[0]?.querySelector('svg g.hf-range-guide')
  const lines = g ? [...g.querySelectorAll('line')].map(l => ({
    key: l.getAttribute('data-hf-guide'),
    x1: +l.getAttribute('x1'), y1: +l.getAttribute('y1'),
    x2: +l.getAttribute('x2'), y2: +l.getAttribute('y2'),
    stroke: l.getAttribute('stroke'), width: +l.getAttribute('stroke-width'),
  })) : []
  return {
    pageCount: pages.length,
    counts: pages.map((_, i) => {
      const gi = ed.renderer.pageEls[i]?.querySelector('svg g.hf-range-guide')
      return gi ? gi.querySelectorAll('line').length : -1
    }),
    pw: pg.w, ph: pg.h, m: { ...pg.margins },
    lines, pointerEvents: g ? getComputedStyle(g).pointerEvents : null,
  }
})

const expectedLines = (d) => {
  const arm = 24
  const xL = Math.round(d.m.left) + 0.5
  const xR = Math.round(d.pw - d.m.right) + 0.5
  const yT = Math.round(d.m.top) + 0.5
  const yB = Math.round(d.ph - d.m.bottom) + 0.5
  return [
    ['header-left', xL - arm, yT, xL, yT], ['header-left', xL, yT, xL, yT + arm],
    ['header-right', xR, yT, xR + arm, yT], ['header-right', xR, yT, xR, yT + arm],
    ['footer-left', xL - arm, yB, xL, yB], ['footer-left', xL, yB - arm, xL, yB],
    ['footer-right', xR, yB, xR + arm, yB], ['footer-right', xR, yB - arm, xR, yB],
  ].map(([key, x1, y1, x2, y2]) => ({ key, x1, y1, x2, y2 }))
}
const matches = (d) => {
  if (d.lines.length !== 8) return false
  return expectedLines(d).every(e => d.lines.some(l =>
    l.key === e.key && near(l.x1, e.x1) && near(l.y1, e.y1) && near(l.x2, e.x2) && near(l.y2, e.y2)))
}
const sig = (d) => JSON.stringify(d.lines.map(l => [l.key, l.x1, l.y1, l.x2, l.y2]))

await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.setInputFiles('input[type=file]', fixture('sample.docx'))
await page.waitForFunction(() => !!window.__kwebEd && (window.__kwebEd.layout?.pages?.length || 0) > 0, null, { timeout: 30000 })
await page.waitForTimeout(1000)

const d0 = await readCorner()
check('每页都有 8 条固定页边距角标',
  d0.counts.length === d0.pageCount && d0.counts.length > 0 && d0.counts.every(c => c === 8), d0.counts)
check('角标组不拦截鼠标', d0.pointerEvents === 'none', d0.pointerEvents)

const byKey = {}
for (const l of d0.lines) (byKey[l.key] ||= []).push(l)
const xL = Math.round(d0.m.left) + 0.5
const xR = Math.round(d0.pw - d0.m.right) + 0.5
const yT = Math.round(d0.m.top) + 0.5
const yB = Math.round(d0.ph - d0.m.bottom) + 0.5
const oldYH = Math.max(6, d0.m.header || 48) + 0.5
const oldYF = d0.ph - Math.max(24, d0.m.footer || 48) + 0.5

check('顶部落在上页边距、底部落在页高减下页边距（不再用页眉/页脚边距初始化）',
  ['header-left', 'header-right'].every(k => byKey[k]?.some(l => near(l.y1, yT) && near(l.y2, yT) && near(l.y1, l.y2))) &&
  ['footer-left', 'footer-right'].every(k => byKey[k]?.some(l => near(l.y1, yB) && near(l.y2, yB) && near(l.y1, l.y2))) &&
  !near(yT, oldYH) && !near(yB, oldYF),
  { yT, yB, oldYH, oldYF, m: d0.m, ph: d0.ph })
check('左右竖线落在页面左右页边距',
  ['header-left', 'footer-left'].every(k => byKey[k]?.some(l => near(l.x1, xL) && near(l.x2, xL))) &&
  ['header-right', 'footer-right'].every(k => byKey[k]?.some(l => near(l.x1, xR) && near(l.x2, xR))), d0.lines)
check('横臂固定 24px 向纸外伸',
  byKey['header-left']?.some(l => near(l.x1, xL - 24) && near(l.x2, xL)) &&
  byKey['header-right']?.some(l => near(l.x1, xR) && near(l.x2, xR + 24)) &&
  byKey['footer-left']?.some(l => near(l.x1, xL - 24) && near(l.x2, xL)) &&
  byKey['footer-right']?.some(l => near(l.x1, xR) && near(l.x2, xR + 24)), d0.lines)
check('竖臂固定 24px 向页内（不再随内容伸缩）',
  byKey['header-left']?.some(l => near(l.x1, xL) && near(l.x2, xL) && near(l.y1, yT) && near(l.y2, yT + 24)) &&
  byKey['header-right']?.some(l => near(l.x1, xR) && near(l.x2, xR) && near(l.y1, yT) && near(l.y2, yT + 24)) &&
  byKey['footer-left']?.some(l => near(l.x1, xL) && near(l.x2, xL) && near(l.y1, yB - 24) && near(l.y2, yB)) &&
  byKey['footer-right']?.some(l => near(l.x1, xR) && near(l.x2, xR) && near(l.y1, yB - 24) && near(l.y2, yB)), d0.lines)
check('8 条线完整匹配「纸张宽高 + 四边页边距」几何', matches(d0), { exp: expectedLines(d0), got: d0.lines })
check('样式与 kdocs 一致（#e2e2e2 / 1px）',
  d0.lines.length === 8 && d0.lines.every(l => l.stroke === '#e2e2e2' && l.width === 1), d0.lines)

// 固定性：进入页眉编辑、连续增行，8 条角标必须完全不变
await page.evaluate(() => window.__kwebEd.beginHFInline('header', 0))
const box = page.locator('.hf-inline-edit').first()
await box.click()
await page.keyboard.type('1123')
await page.keyboard.press('Enter')
await page.keyboard.type('wefwf')
await page.keyboard.press('Enter')
await page.keyboard.type('third')
await page.waitForTimeout(200)
const dEdit = await readCorner()
check('编辑页眉增行后角标保持固定（不再跟随分割线）',
  matches(dEdit) && sig(dEdit) === sig(d0), { before: sig(d0), after: sig(dEdit) })
await page.evaluate(() => window.__kwebEd.endHFInline(false))
await page.waitForTimeout(150)

// 不同纸张：A3 纵向 → 宽高改变，角标随 newW/newH 重算
await page.evaluate(() => window.__kwebEd.setPageSetup({
  page: { name: 'A3', w: 1123, h: 1587, orient: 'portrait' },
}, 'all'))
await page.waitForTimeout(250)
const dA3 = await readCorner()
check('换纸张（A3 纵向）后角标随页面宽高重算',
  dA3.pw === 1123 && dA3.ph === 1587 && matches(dA3) && sig(dA3) !== sig(d0),
  { pw: dA3.pw, ph: dA3.ph, xR: Math.round(dA3.pw - dA3.m.right) + 0.5, yB: Math.round(dA3.ph - dA3.m.bottom) + 0.5 })

// 横版：宽高交换，角标继续跟随
await page.evaluate(() => window.__kwebEd.setPageSetup({
  page: { name: 'A4', w: 1123, h: 794, orient: 'landscape' },
}, 'all'))
await page.waitForTimeout(250)
const dLand = await readCorner()
check('切横版（宽高交换）后角标随之变化',
  dLand.pw > dLand.ph && matches(dLand) && sig(dLand) !== sig(dA3) && sig(dLand) !== sig(d0),
  { pw: dLand.pw, ph: dLand.ph, xR: Math.round(dLand.pw - dLand.m.right) + 0.5, yB: Math.round(dLand.ph - dLand.m.bottom) + 0.5 })

// 页边距变化：四边边距改小，角标同步
await page.evaluate(() => window.__kwebEd.setPageSetup({
  margins: { left: 72, right: 72, top: 60, bottom: 60 },
}, 'all'))
await page.waitForTimeout(250)
const dMar = await readCorner()
check('页边距变化后角标同步落在新的四边边距',
  dMar.m.left === 72 && dMar.m.right === 72 && dMar.m.top === 60 && dMar.m.bottom === 60 &&
  matches(dMar) && sig(dMar) !== sig(dLand),
  { m: dMar.m, exp: expectedLines(dMar), got: dMar.lines })

// 展示页来源说明
await page.goto(BASE_URL.split('#')[0], { waitUntil: 'networkidle' })
const src = await page.evaluate(() => {
  const a = document.querySelector('#sample .kw-sample-source a')
  return a ? { href: a.getAttribute('href'), text: a.textContent.trim(), target: a.getAttribute('target') } : null
})
check('展示页说明 sample.docx 来源',
  src?.href === 'https://calibre-ebook.com/downloads/demos/demo.docx' &&
  /demo\.docx$/.test(src.text) && src.target === '_blank', src)
check('无运行时错误', errs.length === 0, errs.slice(0, 3))

await browser.close()
console.log(`\n=== ${pass} passed, ${fail} failed ===`)
process.exit(fail ? 1 : 0)
