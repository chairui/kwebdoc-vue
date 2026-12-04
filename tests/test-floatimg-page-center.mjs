import { exe, BASE_URL, fixture } from './_env.mjs'
// docx 浮动图：positionH relativeFrom="page" + align=center 必须页面水平居中。
// sample.docx 的右下绿点（Picture 4 / dot_green.png，26px）就是此类型；
// 旧实现误算为 W - w/2，绿点贴到页面右缘（与腾讯文档/kdocs 不符）。
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1100, height: 820 } })
const errs = []
page.on('pageerror', (e) => errs.push('PAGEERR ' + String(e)))
await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.setInputFiles('input[type=file]', fixture('sample.docx'))
await page.waitForTimeout(2800)

const info = await page.evaluate(() => {
  const ed = window.__kwebEd
  const pg = ed.layout.pages[0]
  const W = pg.width || (pg.margins.left + ed.contentWidth() + pg.margins.right)
  const floats = []
  for (const p of ed.layout.pages) {
    for (const f of (p._floats || [])) {
      if (f.kind === 'floatimg') floats.push({ x: Math.round(f.x), w: Math.round(f.w), wrap: f.wrap })
    }
  }
  // 26px 绿点是 relativeFrom=page + align=center
  const dot = floats.find((f) => f.w === 26)
  return { W, floats, dot }
})

const results = []
let n = 0
const check = (name, cond, detail) => {
  n++
  results.push(`${cond ? 'PASS' : 'FAIL'} [${n}] ${name}${cond ? '' : ' :: ' + JSON.stringify(detail)}`)
}
check('sample.docx 含 26px 页面居中浮动绿点', !!info.dot, info)
if (info.dot) {
  const center = info.dot.x + info.dot.w / 2
  check('浮动绿点水平中心落在页面中心（容差 2px）', Math.abs(center - info.W / 2) <= 2, { center, pageCenter: info.W / 2, dot: info.dot })
  check('浮动绿点未贴页面右缘', info.dot.x + info.dot.w < info.W - 30, info.dot)
}
check('无页面错误', errs.length === 0, errs)

console.log(JSON.stringify(info))
console.log(results.join('\n'))
await browser.close()
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0)
