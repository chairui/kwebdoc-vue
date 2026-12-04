import { exe, BASE_URL, fixture } from './_env.mjs'
import { chromium } from 'playwright-core'

// 回归：sample.docx 的 hanging indent 段落与 kdocs 首行对齐一致（2026-11-30）
// docx: <w:ind w:left="720" w:hanging="720"/> → left=48px, hanging=48px。
// Word/kdocs 语义：首行 = 版心左缘 (margin+0)，续行 = 版心左缘+48px。
// 旧逻辑让该段落继承 Normal 样式的 firstLine=432tw(28.8px)，
// 首行被右移到 margin+28.8px，与 kdocs 截图不一致。
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } })
const errs = []
page.on('pageerror', e => errs.push(String(e)))
await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.setInputFiles('input[type=file]', fixture('sample.docx'))
await page.waitForFunction(() => !!window.__kwebEd && window.__kwebEd.layout.pages.length > 0, null, { timeout: 30000 })
await page.waitForTimeout(1200)

const data = await page.evaluate(() => {
  const ed = window.__kwebEd
  const out = { paras: [], lines: [] }
  for (const b of ed.doc.body) {
    if (b.type !== 'p') continue
    const t = (b.runs || []).map(r => r.text || '').join('')
    if (t.startsWith('For the lovers')) out.paras.push({
      indLeftPx: b.indLeftPx, indHangPx: b.indHangPx, indFirstPx: b.indFirstPx,
    })
  }
  for (const pg of ed.layout.pages) {
    for (const it of pg.body || []) {
      if (it.kind !== 'line') continue
      const pt = ((it.para?.runs) || []).map(r => r.text || '').join('')
      if (pt.startsWith('For the lovers')) out.lines.push(Math.round(it.x0 * 10) / 10)
    }
  }
  return out
})

let pass = 0, fail = 0
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra) } else { fail++; console.log('FAIL', name, extra) } }
const p = data.paras[0]
const lines = data.lines

ok('悬挂段落成功导入', data.paras.length === 1, JSON.stringify(data.paras))
ok('显式 hanging 时清除继承的 firstLine', p?.indFirstPx === 0, JSON.stringify(p))
ok('left/hanging 保留为 48px', p?.indLeftPx === 48 && p?.indHangPx === 48, JSON.stringify(p))
ok('段落至少排版为两行', lines.length >= 2, JSON.stringify(lines))
ok('首行左缘 = 页边距 96px（与 kdocs 一致）', lines[0] === 96, JSON.stringify(lines[0]))
ok('续行左缘统一 = 页边距 + 48px', lines.length > 1 && lines.slice(1).every(x => x === 144), JSON.stringify(lines))
ok('首行相对续行左突出 48px', lines.length > 1 && Math.abs(lines[1] - lines[0] - 48) < 0.1, JSON.stringify(lines))
ok('无页面 JS 错误', errs.length === 0, JSON.stringify(errs))

await browser.close()
console.log(`\nRESULT ${pass} pass / ${fail} fail`)
process.exit(fail ? 1 : 0)
