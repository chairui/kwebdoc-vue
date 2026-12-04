// 回归：sample.docx 左右箭头（页面绝对定位 + 四周型）文字环绕
// 文字须同时避开左右箭头：左边界在左箭头右缘，右边界在右箭头左缘。
import { exe, BASE_URL, fixture } from './_env.mjs'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1100, height: 820 } })
await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.setInputFiles('input[type=file]', fixture('sample.docx'))
await page.waitForTimeout(3000)

const d = await page.evaluate(() => {
  const ed = window.__kwebEd
  let pg = null
  for (const p of ed.layout.pages) {
    const arrows = (p._floats || []).filter(f => f.kind === 'floatimg' && f.w === 102 && f.wrap === 'square')
    if (arrows.length >= 2) { pg = { p, arrows }; break }
  }
  if (!pg) return { found: false }
  const left = pg.arrows.find(a => a.x < 400), right = pg.arrows.find(a => a.x > 400)
  const lines = []
  for (const it of pg.p.body) {
    if (it.kind !== 'line') continue
    const t = (it.atoms || []).map(a => a.text).join('')
    if (/^Images$|Images can be of three|images that are part|normal text flow|Inline images do not|small in size|The next category/.test(t)) {
      const maxEnd = Math.max(...it.atoms.map(a => a.x + a.w))
      const minX = Math.min(...it.atoms.map(a => a.x))
      lines.push({ t, x0: it.x0, minX, maxEnd, align: it.para?.align })
    }
  }
  return {
    found: true,
    left: { x: left.x, right: left.x + left.w },
    right: { x: right.x, right: right.x + right.w },
    lines,
  }
})

let pass = 0, fail = 0
const check = (n, ok, d) => { if (ok) { pass++; console.log('  PASS', n) } else { fail++; console.log('  FAIL', n, JSON.stringify(d)) } }
check('识别到左右两个箭头浮动图', d.found && d.left && d.right, d)
if (d.found) {
  const narrow = d.lines.filter(l => !l.t.startsWith('The next category'))
  check('文字左边界避开左箭头', narrow.length > 0 && narrow.every(l => l.minX >= d.left.right - 1), { narrow, left: d.left })
  check('文字右边界避开右箭头（不再覆盖）', narrow.length > 0 && narrow.every(l => l.maxEnd <= d.right.x + 1), { narrow, right: d.right })
  check('文字断成多行形成环绕', narrow.length >= 5, { n: narrow.length })
  // kdocs 实测：标题在左右箭头之间居中，正文按避让区重新断行，图片下方恢复版心宽。
  const title = d.lines.find(l => l.t.trim() === 'Images')
  check('标题在左右箭头之间居中', !!title && Math.abs((title.minX + title.maxEnd) / 2 - (d.left.right + d.right.x) / 2) < 4, title)
  const texts = d.lines.map(l => l.t.replace(/\s+/g, ' ').trim())
  check('第一行在 images 后断行', texts.some(t => t === 'Images can be of three main types. Inline images'), texts)
  check('第二行合并 are images ... like', texts.some(t => t === 'are images that are part of the normal text flow, like'), texts)
  check('第三行不含 cause', texts.some(t => t.startsWith('this image of a green dot') && t.includes('Inline images do not') && !t.includes('cause')), texts)
  check('第四行以 cause breaks 起始', texts.some(t => t === 'cause breaks in the text and are usually small in size.'), texts)
  const next = d.lines.find(l => l.t.startsWith('The next category'))
  check('图片下方文字恢复版心宽', !!next && next.x0 <= d.left.x + 2, next)
}
console.log(`\n箭头文字环绕回归 ${pass}/${pass + fail}`)
await browser.close()
process.exit(fail ? 1 : 0)
