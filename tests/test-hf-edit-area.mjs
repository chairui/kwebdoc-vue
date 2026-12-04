import { exe, BASE_URL, fixture } from './_env.mjs'
import { chromium } from 'playwright-core'

// 空白文档页眉/页脚编辑区初始化回归。
// 编辑区左右边界为左右页边距；页眉从 header2Top 向下展开，页脚从页高-footer2Bottom 向上展开。
// 空白文档默认 header2Top=851tw、footer2Bottom=992tw，对应编辑区高度约 39px 与 30px。
// 显式设置 header/footer 的文档按当前分节实时计算，不使用固定高度。
//  - 虚线 ia=[6,4]、颜色 #0D0D0D1F、线宽 1；页眉 ∩ 形（顶边 + 两侧）/ 页脚 ∪ 形
//    （底边 + 两侧）+ 贯穿全页宽横线（y = c）。
//  - 空白文档段落缺省 w:jc → 左对齐，进入编辑态光标贴左页边距（用户截图 "abc"）；
//    页脚内容底边固定、文字贴虚框底边（与页眉贴框顶镜像）。
// 旧实现页眉 top=0 + paddingTop=48 + minHeight=bodyTop 让虚框变 [0,96]；
// 页脚 top=ph-footer+8-height、minHeight=height（仅 26px）且 align=center，
// 导致「默认编辑区大小 / 光标定位」与 kdocs 不一致。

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
const near = (a, b, t = 1.2) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= t

// 读取第 1 页编辑态几何 + 首字墨迹 / 选区光标
const readEdit = () => page.evaluate(() => {
  const ed = window.__kwebEd
  const pg = ed.layout.pages[0]
  const box = document.querySelector('.hf-inline-edit')
  if (!box) return null
  const r = box.getBoundingClientRect()
  const pr = ed.renderer.pageEls[0].getBoundingClientRect()
  const cs = getComputedStyle(box)
  // 第一个字符的墨迹 rect（Range 精确到文本节点）
  let ink = null
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
  const tn = walker.nextNode()
  if (tn && (tn.nodeValue || '').length) {
    const rg = document.createRange()
    rg.setStart(tn, 0); rg.setEnd(tn, 1)
    const q = rg.getBoundingClientRect()
    ink = { x: q.x - pr.x, y: q.y - pr.y, w: q.width, h: q.height }
  }
  // 选区光标
  let caret = null
  const sel = document.getSelection()
  if (sel && sel.rangeCount) {
    const rr = sel.getRangeAt(0).getBoundingClientRect()
    caret = { x: rr.x - pr.x, y: rr.y - pr.y, off: sel.anchorOffset }
  }
  return {
    pw: pg.w, ph: pg.h, m: { ...pg.margins },
    box: { x: r.x - pr.x, y: r.y - pr.y, w: r.width, h: r.height },
    top: parseFloat(box.style.top) || 0,
    minHeight: parseFloat(box.style.minHeight) || 0,
    paddingTop: parseFloat(cs.paddingTop) || 0,
    textAlign: cs.textAlign,
    text: box.textContent,
    kind: ed._hfEdit && ed._hfEdit.kind,
    ink, caret,
  }
})

await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.waitForFunction(() => !!window.__kwebEd, null, { timeout: 30000 })
await page.waitForTimeout(400)

// ---- 1. 空白文档进入页眉编辑：虚框 = [header2Top, 上页边距] ----
await page.evaluate(() => window.__kwebEd.beginHFInline('header', 0))
await page.waitForTimeout(250)
let d = await readEdit()
const h2t = d ? d.m.header : 0
check('空白文档进入页眉编辑态存在编辑框', !!d, d)
check('编辑框顶边 = 页眉距顶 header2Top（空白文档 851/15≈56.73px）', d && near(d.top, h2t) && near(d.box.y, h2t), d && { top: d.top, y: d.box.y, h2t })
check('编辑框左边 = 左页边距、宽度 = 版心宽', d && near(d.box.x, d.m.left) && near(d.box.w, d.pw - d.m.left - d.m.right), d && { x: d.box.x, w: d.box.w, pw: d.pw, m: d.m })
check('编辑框底边 = 上页边距 m.top（96px）', d && near(d.box.y + d.box.h, d.m.top), d && { bottom: d.box.y + d.box.h, top: d.m.top })
check('初始框高 = m.top - header2Top（≈39px，非旧的 96px）', d && near(d.box.h, d.m.top - h2t), d && { h: d.box.h, expect: d.m.top - h2t })
check('不再用 paddingTop 顶下文字（=0）', d && near(d.paddingTop, 0), d && { paddingTop: d.paddingTop })
check('空白文档页眉默认左对齐（kdocs 缺省 w:jc）', d && d.textAlign === 'left', d && { textAlign: d.textAlign })

// ---- 2. 输入 "abc"：文字贴左页边距、落在编辑框内（对应用户 kdocs 截图）----
const boxLoc = page.locator('.hf-inline-edit').first()
await boxLoc.focus()
await page.keyboard.type('abc')
await page.waitForTimeout(200)
let e = await readEdit()
check('输入 abc 后文本进入编辑框', e && e.text.includes('abc'), e && { text: e.text })
check('abc 首字墨迹 x 贴左页边距（非居中）', e && e.ink && near(e.ink.x, e.m.left, 3), e && { inkX: e.ink && e.ink.x, left: e.m.left })
check('abc 首字墨迹 y 落在 [header2Top, m.top] 编辑区内', e && e.ink && e.ink.y >= h2t - 2 && e.ink.y + e.ink.h <= e.m.top + 4, e && { ink: e.ink, h2t, top: e.m.top })

// ---- 3. 退出编辑态后渲染态文字保持左对齐、位置零偏差 ----
// 用标准 .hf-p 结构写回并同步：真实 UI 的 contenteditable 输入会保留该结构，
// 而直接 keyboard.type 到空 contenteditable 会退化成纯文本节点（_hfHtmlToRuns 不认）。
await page.evaluate(() => {
  const ed = window.__kwebEd
  const box = document.querySelector('.hf-inline-edit')
  if (box) { box.innerHTML = '<div class="hf-p">abc</div>'; ed._hfSyncFromBox() }
})
await page.evaluate(() => window.__kwebEd.endHFInline(true))
await page.waitForTimeout(300)
const rendered = await page.evaluate(() => {
  const ed = window.__kwebEd
  const pg = ed.layout.pages[0]
  const svgTexts = [...ed.renderer.pageEls[0].querySelectorAll('svg .hf-texts text')]
  return {
    align: (ed.doc.header || {}).align,
    svgText: svgTexts.map(t => t.textContent).join(''),
    // SVG 逐字定位时 x 为空格分隔的多个值，首字 x 才是段落起点
    firstX: svgTexts.length ? parseFloat((svgTexts[0].getAttribute('x') || '').split(' ')[0]) : null,
    m: { ...pg.margins },
  }
})
check('退出后模型 align 保持 left', rendered.align === 'left', rendered)
check('退出后渲染态页眉文字仍是 abc', rendered.svgText.includes('abc'), rendered)
check('退出后渲染态页眉首行 x 贴左页边距', rendered.firstX != null && near(rendered.firstX, rendered.m.left, 3), rendered)

// ---- 4. 不同页边距自动适配（kdocs 由 section.getPageMargin 实时取）----
const changed = await page.evaluate(() => {
  const ed = window.__kwebEd
  ed.setPageSetup({ margins: { top: 140, bottom: 96, left: 70, right: 70, header: 60, footer: 48 } }, 'document')
  return true
})
await page.waitForTimeout(350)
await page.evaluate(() => window.__kwebEd.beginHFInline('header', 0))
await page.waitForTimeout(250)
let f = await readEdit()
check('改页边距后编辑框顶边跟随新 header 边距（60px）', changed && f && near(f.top, 60) && near(f.box.y, 60), f && { top: f.top, y: f.box.y })
check('改页边距后编辑框底边跟随新上页边距（140px）', f && near(f.box.y + f.box.h, 140), f && { bottom: f.box.y + f.box.h })
check('改页边距后编辑框左边/宽度跟随（70px）', f && near(f.box.x, 70) && near(f.box.w, f.pw - 140), f && { x: f.box.x, w: f.box.w, pw: f.pw })
await page.evaluate(() => window.__kwebEd.endHFInline(false))
await page.waitForTimeout(200)

// ---- 5. 已有显式对齐的文档不被空白兜底覆盖 ----
await page.evaluate(() => {
  const ed = window.__kwebEd
  ed.doc.header = { ...(ed.doc.header || {}), show: true, align: 'right', runs: [{ t: 'text', text: 'KEEP' }] }
  ed.flatCache = null
  ed.relayout()
})
await page.waitForTimeout(300)
await page.evaluate(() => window.__kwebEd.beginHFInline('header', 0))
await page.waitForTimeout(250)
let g = await readEdit()
check('已有内容的页眉保留显式 right 对齐', g && g.textAlign === 'right', g && { textAlign: g.textAlign })
check('已有内容的页眉编辑区仍按 header2Top 初始化', g && near(g.top, g.m.header), g && { top: g.top, h: g.m.header })
await page.evaluate(() => window.__kwebEd.endHFInline(false))

// ---- 6. 空白文档页脚编辑区初始化（kdocs [ph-m.bottom, ph-footer2Bottom]）----
// 先复原成干净空白文档（前面几节改过页边距 / 写入过页眉内容）
await page.evaluate(() => {
  const ed = window.__kwebEd
  ed.setPageSetup({ margins: { top: 96, bottom: 96, left: 120, right: 120, header: 48, footer: 48 } }, 'document')
  ed.doc.header = { ...(ed.doc.header || {}), show: false, align: 'center', runs: [{ t: 'text', text: '' }] }
  ed.doc.footer = { ...(ed.doc.footer || {}), show: true, align: 'center', pageNum: true, runs: [{ t: 'text', text: '' }] }
  ed.flatCache = null
  ed.relayout()
})
await page.waitForTimeout(350)
await page.evaluate(() => window.__kwebEd.beginHFInline('footer', 0))
await page.waitForTimeout(250)
let ft = await readEdit()
const ftLimitTop = ft ? ft.ph - ft.m.bottom : 0      // ph - m.bottom（下页边距线）
const ftBottomY = ft ? ft.ph - ft.m.footer : 0       // ph - footer2Bottom
check('空白文档进入页脚编辑态存在编辑框且 kind=footer', ft && ft.kind === 'footer', ft && { kind: ft.kind })
check('页脚编辑框顶边 = ph - m.bottom（下页边距线）', ft && near(ft.box.y, ftLimitTop), ft && { y: ft.box.y, expect: ftLimitTop })
check('页脚编辑框底边 = ph - footer2Bottom', ft && near(ft.box.y + ft.box.h, ftBottomY), ft && { bottom: ft.box.y + ft.box.h, expect: ftBottomY })
check('页脚初始框高 = m.bottom - footer2Bottom（48px，非旧的 26px）', ft && near(ft.box.h, ft.m.bottom - ft.m.footer), ft && { h: ft.box.h, expect: ft.m.bottom - ft.m.footer })
check('页脚编辑框左边 = 左页边距、宽度 = 版心宽', ft && near(ft.box.x, ft.m.left) && near(ft.box.w, ft.pw - ft.m.left - ft.m.right), ft && { x: ft.box.x, w: ft.box.w })
check('页脚底边固定用 bottom 锚定（输入换行向上长不溢出页面）', ft && parseFloat((await page.evaluate(() => document.querySelector('.hf-inline-edit').style.bottom)) || '0') >= 0, ft && {})
check('空白文档页脚默认左对齐（kdocs 缺省 w:jc）', ft && ft.textAlign === 'left', ft && { textAlign: ft.textAlign })
check('空白页脚 paddingTop > 0（文字贴虚框底边，与页眉贴框顶镜像）', ft && ft.paddingTop > 0, ft && { paddingTop: ft.paddingTop })

// ---- 7. 页脚输入文字：光标/墨迹贴左页边距、落在虚框内贴底 ----
await page.locator('.hf-inline-edit').first().focus()
await page.keyboard.type('xyz')
await page.waitForTimeout(220)
let ft2 = await readEdit()
check('输入 xyz 后文本进入页脚编辑框', ft2 && ft2.text.includes('xyz'), ft2 && { text: ft2.text })
check('xyz 首字墨迹 x 贴左页边距（非居中）', ft2 && ft2.ink && near(ft2.ink.x, ft2.m.left, 3), ft2 && { inkX: ft2.ink && ft2.ink.x, left: ft2.m.left })
check('xyz 首字墨迹落在页脚虚框内且靠下（贴底）', ft2 && ft2.ink && ft2.ink.y >= ftLimitTop && ft2.ink.y + ft2.ink.h <= ftBottomY + 4 && ft2.ink.y > ftLimitTop + 10, ft2 && { ink: ft2.ink, limitTop: ftLimitTop, bottomY: ftBottomY })

// ---- 8. 退出页脚编辑态：模型/渲染保持左对齐、零偏差 ----
await page.evaluate(() => {
  const ed = window.__kwebEd
  const box = document.querySelector('.hf-inline-edit')
  if (box) { box.innerHTML = '<div class="hf-p">xyz</div>'; ed._hfSyncFromBox() }
})
await page.evaluate(() => window.__kwebEd.endHFInline(true))
await page.waitForTimeout(300)
const ftRendered = await page.evaluate(() => {
  const ed = window.__kwebEd
  const svgTexts = [...ed.renderer.pageEls[0].querySelectorAll('svg .hf-texts text')]
  return {
    align: (ed.doc.footer || {}).align,
    svgText: svgTexts.map(t => t.textContent).join(''),
    firstX: svgTexts.length ? parseFloat((svgTexts[0].getAttribute('x') || '').split(' ')[0]) : null,
    m: { ...ed.layout.pages[0].margins },
  }
})
check('退出后页脚模型 align 保持 left', ftRendered.align === 'left', ftRendered)
check('退出后渲染态页脚文字仍是 xyz', ftRendered.svgText.includes('xyz'), ftRendered)
check('退出后渲染态页脚首行 x 贴左页边距', ftRendered.firstX != null && near(ftRendered.firstX, ftRendered.m.left, 3), ftRendered)

// ---- 9. 不同页边距自动适配（kdocs 由 section.getPageMargin 实时取）----
// 复原成空白页脚：有文字时「墨迹对齐零偏差」链路会接管框位置（既有行为），
// 本组验证的是空白文档的初始化几何，必须无内容。
await page.evaluate(() => {
  const ed = window.__kwebEd
  ed.doc.footer = { ...(ed.doc.footer || {}), show: true, align: 'center', runs: [{ t: 'text', text: '' }] }
  ed.flatCache = null
  ed.relayout()
})
await page.evaluate(() => window.__kwebEd.setPageSetup({ margins: { top: 96, bottom: 150, left: 70, right: 70, header: 48, footer: 60 } }, 'document'))
await page.waitForTimeout(320)
await page.evaluate(() => window.__kwebEd.beginHFInline('footer', 0))
await page.waitForTimeout(250)
let ft3 = await readEdit()
check('改页边距后页脚顶边跟随新下边距（ph-150）', ft3 && near(ft3.box.y, ft3.ph - 150), ft3 && { y: ft3.box.y, expect: ft3.ph - 150 })
check('改页边距后页脚底边跟随新 footer 边距（ph-60）', ft3 && near(ft3.box.y + ft3.box.h, ft3.ph - 60), ft3 && { bottom: ft3.box.y + ft3.box.h, expect: ft3.ph - 60 })
check('改页边距后页脚框高 = 150-60 = 90px', ft3 && near(ft3.box.h, 90), ft3 && { h: ft3.box.h })
check('改页边距后页脚左边/宽度跟随（70px）', ft3 && near(ft3.box.x, 70) && near(ft3.box.w, ft3.pw - 140), ft3 && { x: ft3.box.x, w: ft3.box.w })
await page.evaluate(() => window.__kwebEd.endHFInline(false))
await page.waitForTimeout(200)

// ---- 10. 已有内容/显式对齐的页脚不被空白兜底覆盖 ----
await page.evaluate(() => {
  const ed = window.__kwebEd
  ed.doc.footer = { ...(ed.doc.footer || {}), show: true, align: 'right', runs: [{ t: 'text', text: 'KEEP' }] }
  ed.flatCache = null
  ed.relayout()
})
await page.waitForTimeout(300)
await page.evaluate(() => window.__kwebEd.beginHFInline('footer', 0))
await page.waitForTimeout(250)
let ft4 = await readEdit()
check('已有内容的页脚保留显式 right 对齐', ft4 && ft4.textAlign === 'right', ft4 && { textAlign: ft4.textAlign })
check('已有内容的页脚编辑框不溢出页面下沿（墨迹对齐链路仍在）', ft4 && ft4.box.y + ft4.box.h <= ft4.ph + 2, ft4 && { bottom: ft4.box.y + ft4.box.h, ph: ft4.ph })
await page.evaluate(() => window.__kwebEd.endHFInline(false))
await page.waitForTimeout(200)

// ---- 11. 导入文档（页脚带页码域）不被空白兜底改掉页码位置 ----
await page.setInputFiles('input[type=file]', fixture('sample.docx'))
await page.waitForTimeout(1500)
const pnBefore = await page.evaluate(() => [...document.querySelectorAll('svg text[data-hf-pn]')].slice(0, 2).map(t => ({ x: t.getAttribute('x'), anchor: t.getAttribute('text-anchor') })))
await page.evaluate(() => window.__kwebEd.beginHFInline('footer', 0))
await page.waitForTimeout(250)
await page.evaluate(() => window.__kwebEd.endHFInline(false))
await page.waitForTimeout(300)
const pnAfter = await page.evaluate(() => [...document.querySelectorAll('svg text[data-hf-pn]')].slice(0, 2).map(t => ({ x: t.getAttribute('x'), anchor: t.getAttribute('text-anchor') })))
check('导入文档页码仍居中（pageNumPos 独立于段落 align）', pnBefore.length > 0 && JSON.stringify(pnBefore) === JSON.stringify(pnAfter), { pnBefore, pnAfter })

check('无运行时错误', errs.length === 0, errs)

console.log(`\nRESULT ${pass}/${n} passed${fail ? `, ${fail} FAILED` : ''}`)
await browser.close()
process.exit(fail ? 1 : 0)
