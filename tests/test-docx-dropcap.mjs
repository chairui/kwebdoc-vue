import { exe, BASE_URL, fixture } from './_env.mjs'
// Dropcaps 段字母 D 右侧文字的断行与环绕行数回归。
// kdocs 实测 D 右侧连续 4 行缩进（第 4 行仍是 "when converting. …font size and"），
// 第 5 行 "line height…" 才回到版心左缘；旧实现只环绕 3 行，且把 "drop-cap " 后的
// 空格单独截成一行，导致后续所有行错位。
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
  const i = ed.doc.body.findIndex(b => b.dropCap)
  const capPara = ed.doc.body[i]
  const para = ed.doc.body[i + 1]
  const pg = ed.layout.pages.find(p => (p.body || []).some(it => it.para === para))
  const lines = (pg?.body || []).filter(it => it.kind === 'line' && it.para === para)
    .map(it => ({ y: it.y, x0: it.x0, text: (it.atoms || []).map(a => a.text).join('') }))
  const capItem = (pg?.body || []).find(it => it.kind === 'dropcap' && it.para === capPara)
  const dText = [...document.querySelectorAll('svg text')].find(t => t.textContent === 'D')
  const bodyText = [...document.querySelectorAll('svg text')].find(t => (t.textContent || '').startsWith('rop caps'))
  const dBox = dText?.getBBox(), bodyBox = bodyText?.getBBox()
  const capLine = (pg?.body || []).find(it => it.kind === 'line' && it.para === capPara)
  // 光标几何：kdocs 在 D 前的光标只有 0.8em（62.5px，约 2.45 个正文行），
  // 通用 1.7em 规则会画出 132.6px、跨越 5.6 行的长竖线。普通正文行仍须 1.7em。
  const readCaret = (pid, off) => {
    ed.caret = { pid, off }
    ed.sel = { anchorPid: pid, anchorOff: off, focusPid: pid, focusOff: off, collapsed: true }
    ed.refreshSel()
    const kc = document.querySelector('.kcaret')
    if (!kc) return null
    const y1 = parseFloat(kc.getAttribute('y1')), y2 = parseFloat(kc.getAttribute('y2'))
    return { y1, y2, h: y2 - y1 }
  }
  const dropCaret = readCaret(capPara.uid, 0)
  const bodyCaret = readCaret(para.uid, 0)
  const firstBodyRun = (pg?.body || []).find(it => it.kind === 'line' && it.para === para)?.atoms?.[0]?.run
  const bodyFontPx = firstBodyRun && firstBodyRun.size ? firstBodyRun.size * 4 / 3 : 14 * 4 / 3
  return {
    dropCaret, bodyCaret, bodyFontPx,
    dropCap: capPara?.dropCap || null,
    runSize: capPara?.runs?.[0]?.size || null,
    dFont: dText?.getAttribute('font-size') || null,
    dBaseline: dText ? parseFloat(dText.getAttribute('y')) : null,
    bodyBaseline: bodyText ? parseFloat(bodyText.getAttribute('y')) : null,
    dTop: dBox?.y ?? null,
    bodyTop: bodyBox?.y ?? null,
    capTextDy: capLine?.textDy ?? null,
    cap: capItem ? { x: capItem.x, w: capItem.w, h: capItem.h, gap: capItem.gap } : null,
    left: ed.doc.margins?.left ?? null,
    lines,
  }
})

check('解析出 w:framePr dropCap（lines=3, sz=58.5）',
  d.dropCap && d.dropCap.lines === 3 && d.dropCap.sz === 58.5 && d.runSize === 58.5, d)
check('D 字形按 58.5pt = 78px 渲染', d.dFont === '78px', d.dFont)
check('D 不套正文垂直居中，使用首字下沉默认基线（textDy≈-11.7px）',
  d.capTextDy != null && Math.abs(d.capTextDy + 11.7) < 0.01, d.capTextDy)
check('D 基线比正文首行基线低约 40px（kdocs 实测 40.45px）',
  d.dBaseline != null && d.bodyBaseline != null && Math.abs((d.dBaseline - d.bodyBaseline) - 40.45) < 1,
  { dBaseline: d.dBaseline, bodyBaseline: d.bodyBaseline, delta: d.dBaseline - d.bodyBaseline })
check('D 字形顶部高出正文首行约 17px（kdocs 实测 17.05px）',
  d.dTop != null && d.bodyTop != null && Math.abs((d.bodyTop - d.dTop) - 17.05) < 1,
  { dTop: d.dTop, bodyTop: d.bodyTop, delta: d.bodyTop - d.dTop })
check('绕排高度按真实字形占 4 行（96px），而非 3×24=72px', d.cap && d.cap.h === 96, d.cap)
check('D 与文字无额外 6px 间隙', d.cap && d.cap.gap === 0, d.cap)
check('前 4 行文字相对 D 缩进起排', d.lines.length >= 5 && d.lines.slice(0, 4).every(l => l.x0 > (d.left || 96) + 40), d.lines.slice(0, 5))
check('第 5 行起回到版心左缘', d.lines.length >= 5 && Math.abs(d.lines[4].x0 - (d.left || 96)) < 0.5, d.lines[4])
check('第一行断在 "start of a"', d.lines[0]?.text.trim().endsWith('start of a'), d.lines[0]?.text)
check('第二行断在 "a drop-cap"', d.lines[1]?.text.trim().endsWith('a drop-cap'), d.lines[1]?.text)
check('第三行包含行尾 "this is not possible"', d.lines[2]?.text.includes('this is not possible'), d.lines[2]?.text)
check('第四行从 "when converting" 起、断在 "font size and"',
  d.lines[3]?.text.trim().startsWith('when converting') && d.lines[3]?.text.trim().endsWith('font size and'), d.lines[3]?.text)
check('第五行从 "line height" 起（kdocs 同口径）', d.lines[4]?.text.trim().startsWith('line height'), d.lines[4]?.text)
check('没有只含空格的孤立行', d.lines.every(l => l.text.trim().length > 0), d.lines.map(l => l.text))
check('首字下沉光标高按 kdocs 0.8em（62.4px），不再用通用 1.7em（132.6px）',
  d.dropCaret && Math.abs(d.dropCaret.h - 62.4) < 0.5, d.dropCaret)
check('首字下沉光标顶与 kdocs 一致：比正文首行墨迹顶高约 1.5px',
  d.dropCaret && d.bodyTop != null && Math.abs((d.bodyTop - d.dropCaret.y1) - 1.5) < 1.5,
  { y1: d.dropCaret?.y1, bodyTop: d.bodyTop, delta: d.bodyTop - (d.dropCaret?.y1 ?? 0) })
check('普通正文行光标仍为 1.7em（未受首字下沉特例影响）',
  d.bodyCaret && Math.abs(d.bodyCaret.h - d.bodyFontPx * 1.7) < 0.5,
  { bodyCaret: d.bodyCaret, bodyFontPx: d.bodyFontPx, expected: d.bodyFontPx * 1.7 })
check('无运行时错误', errs.length === 0, errs.slice(0, 3))

console.log(`\n=== ${pass} passed, ${fail} failed ===`)
await browser.close()
process.exit(fail ? 1 : 0)
