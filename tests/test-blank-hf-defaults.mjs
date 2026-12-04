import { exe, BASE_URL } from './_env.mjs'
import { chromium } from 'playwright-core'
import { createRequire } from 'node:module'
import { fileURLToPath, URL } from 'node:url'

// core 与本项目在 $GITHUB_WORKSPACE 下为兄弟目录，本地亦然，统一相对解析。
const coreDistUrl = fileURLToPath(new URL('../../kwebdoc-core/dist/index.js', import.meta.url))

// 空白文档默认初始化值回归。
// 默认 header2Top=851tw、footer2Bottom=992tw，页边距为 1440/1440/1800/1800tw。
// 正文默认五号 10.5pt，页眉页脚默认小五 9pt；编辑区高度由分节边距计算。

const browser = await chromium.launch({ executablePath: exe })
let n = 0, pass = 0, fail = 0
const errs = []
const check = (name, cond, detail) => {
  n++
  if (cond) pass++; else fail++
  console.log(`${cond ? 'PASS' : 'FAIL'} [${n}] ${name}${cond ? '' : ' :: ' + JSON.stringify(detail)}`)
}
const near = (a, b, t = 0.6) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= t
const H2T = 851 / 15
const F2B = 992 / 15

// 每个用例用全新页面，保证拿到未经任何编辑/autosave 污染的「干净空白文档」
async function blank() {
  const p = await browser.newPage({ viewport: { width: 1400, height: 1000 } })
  p.on('pageerror', (e) => errs.push(String(e)))
  await p.goto(BASE_URL, { waitUntil: 'networkidle' })
  await p.waitForFunction(() => !!window.__kwebEd, null, { timeout: 30000 })
  await p.waitForTimeout(280)
  return p
}
const readEdit = (p) => p.evaluate(() => {
  const ed = window.__kwebEd
  const pg = ed.layout.pages[0]
  const box = document.querySelector('.hf-inline-edit')
  const pr = ed.renderer.pageEls[0].getBoundingClientRect()
  const o = { m: { ...pg.margins }, ph: pg.h, pw: pg.w }
  if (box) {
    const r = box.getBoundingClientRect(), cs = getComputedStyle(box)
    o.box = { x: r.x - pr.x, y: r.y - pr.y, w: r.width, h: r.height }
    o.style = { top: parseFloat(box.style.top) || 0, minHeight: parseFloat(box.style.minHeight) || 0,
      paddingTop: parseFloat(cs.paddingTop) || 0, fontSize: cs.fontSize, textAlign: cs.textAlign }
  }
  return o
})

// ---- 1. 默认分节边距 = kdocs 空白文档 851/992 twips ----
{
  const p = await blank()
  const d = await readEdit(p)
  check('默认页眉距边界 = 851/15 ≈ 56.73px（非旧的 48px）', near(d.m.header, H2T), d.m)
  check('默认页脚距边界 = 992/15 ≈ 66.13px（非旧的 48px）', near(d.m.footer, F2B), d.m)
  check('四边页边距保持 96/96/120/120', near(d.m.top, 96) && near(d.m.bottom, 96) && near(d.m.left, 120) && near(d.m.right, 120), d.m)
  await p.close()
}

// ---- 2. 默认页眉编辑区：高 ≈ 39px、顶 = header2Top、底 = m.top ----
{
  const p = await blank()
  await p.evaluate(() => window.__kwebEd.beginHFInline('header', 0))
  await p.waitForTimeout(200)
  const d = await readEdit(p)
  check('默认页眉编辑框顶边 = header2Top', near(d.box.y, H2T) && near(d.style.top, H2T), d)
  check('默认页眉编辑框底边 = 上页边距 96px', near(d.box.y + d.box.h, 96), d)
  check('默认页眉编辑框高 ≈ 96-56.73 = 39.27px（非旧的 48px）', near(d.box.h, 96 - H2T), d)
  check('默认页眉编辑态字号 = 12px（小五 9pt，与 kdocs 页眉文字一致）', d.style.fontSize === '12px', d.style)
  await p.close()
}

// ---- 3. 默认页脚编辑区：高 ≈ 30px、底边固定、文字贴底 ----
{
  const p = await blank()
  await p.evaluate(() => window.__kwebEd.beginHFInline('footer', 0))
  await p.waitForTimeout(200)
  const d = await readEdit(p)
  const bottomY = d.ph - F2B
  check('默认页脚编辑框顶边 = ph - m.bottom', near(d.box.y, d.ph - d.m.bottom), d)
  check('默认页脚编辑框底边 = ph - footer2Bottom', near(d.box.y + d.box.h, bottomY), d)
  check('默认页脚编辑框高 ≈ 96-66.13 = 29.87px（≈30px，非旧的 48px）', near(d.box.h, 96 - F2B), d)
  check('默认页脚 paddingTop > 0（文字贴虚框底）', d.style.paddingTop > 0, d.style)
  check('默认页脚编辑态字号 = 12px（小五 9pt，与 kdocs 页脚 "123" 一致）', d.style.fontSize === '12px', d.style)
  check('默认页脚左对齐（kdocs 空白段落缺省 w:jc）', d.style.textAlign === 'left', d.style)

  // 输入后首字墨迹贴左页边距、落在虚框内靠下
  await p.locator('.hf-inline-edit').first().focus()
  await p.keyboard.type('123')
  await p.waitForTimeout(200)
  const ink = await p.evaluate(() => {
    const ed = window.__kwebEd, box = document.querySelector('.hf-inline-edit')
    const pr = ed.renderer.pageEls[0].getBoundingClientRect()
    const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
    const tn = w.nextNode()
    if (!tn || !(tn.nodeValue || '').length) return null
    const rg = document.createRange(); rg.setStart(tn, 0); rg.setEnd(tn, 1)
    const q = rg.getBoundingClientRect()
    return { x: q.x - pr.x, y: q.y - pr.y, h: q.height }
  })
  check('输入 123 首字墨迹贴左页边距', ink && near(ink.x, d.m.left, 3), ink)
  check('输入 123 墨迹落在页脚虚框内且靠下', ink && ink.y >= d.box.y && ink.y + ink.h <= bottomY + 4 && ink.y > d.box.y + 8, { ink, box: d.box, bottomY })
  await p.close()
}

// ---- 4. 空白文档工具栏字号回显默认「五号」（10.5pt），下拉勾中「五号」 ----
{
  const p = await blank()
  const label = (await p.locator('.dd-btn.size-btn .lab').innerText()).trim()
  check('空白文档字号框显示「五号」（非「字号」占位）', label === '五号', label)
  await p.locator('.dd-btn.size-btn').click()
  await p.waitForTimeout(120)
  const dd = await p.evaluate(() => {
    const items = [...document.querySelectorAll('[data-panel="size"] .dd-item')]
    return { count: items.length, checked: items.filter(i => i.classList.contains('checked')).map(i => i.textContent.trim()) }
  })
  check('字号下拉仍为 14 项阶梯', dd.count === 14, dd)
  check('字号下拉默认勾中「五号」', dd.checked.length === 1 && dd.checked[0] === '五号', dd)
  await p.close()
}

// ---- 5. 改页边距 / 纸张后自动重算（几何只由 section 决定）----
{
  const p = await blank()
  await p.evaluate(() => window.__kwebEd.setPageSetup({ margins: { top: 120, bottom: 140, left: 70, right: 70, header: 40, footer: 50 } }, 'document'))
  await p.waitForTimeout(250)
  await p.evaluate(() => window.__kwebEd.beginHFInline('footer', 0))
  await p.waitForTimeout(200)
  const d = await readEdit(p)
  check('自定义页边距后页脚顶边 = ph-140', near(d.box.y, d.ph - 140), d)
  check('自定义页边距后页脚底边 = ph-50', near(d.box.y + d.box.h, d.ph - 50), d)
  check('自定义页边距后页脚框高 = 140-50 = 90px', near(d.box.h, 90), d)
  await p.close()
}

// ---- 6. 导出 DOCX 的 pgMar 写回 851/992 twips（kdocs/WPS 空白文档缺省）----
// exportDocx 内部用了 document.createElement('a')，必须在浏览器里调用，
// 把产物以 base64 传回 Node 再用 JSZip 解包校验。
{
  const require = createRequire(import.meta.url)
  const JSZip = require(fileURLToPath(new URL('../../kwebdoc-core/node_modules/jszip', import.meta.url)))
  const p = await blank()
  const b64 = await p.evaluate(async (coreDistUrl) => {
    // exportDocx 不返回 blob，而是内部 createObjectURL + a.click() 触发下载；
    // 拦截 createObjectURL 拿到 zip blob。
    const orig = URL.createObjectURL
    let captured = null
    URL.createObjectURL = function (b) { captured = b; return orig.call(URL, b) }
    try {
      const core = await import(/* @vite-ignore */ '/@fs' + coreDistUrl)
      await core.exportDocx(window.__kwebEd.doc)
    } finally { URL.createObjectURL = orig }
    if (!captured) return null
    const buf = new Uint8Array(await captured.arrayBuffer())
    let s = ''
    for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192))
    return btoa(s)
  }, coreDistUrl)
  await p.close()
  const zip = await JSZip.loadAsync(Buffer.from(b64, 'base64'))
  const xml = await zip.file('word/document.xml').async('string')
  const pgMar = (xml.match(/<w:pgMar[^>]*\/?>/) || [''])[0]
  check('导出 w:pgMar/@w:header = 851', /w:header="851"/.test(pgMar), pgMar)
  check('导出 w:pgMar/@w:footer = 992', /w:footer="992"/.test(pgMar), pgMar)
}

// ---- 7. 默认无页眉分割线（kdocs 默认不自动画横线）----
{
  const p = await blank()
  const cfg = await p.evaluate(() => window.__kwebEd.hfConfig('header'))
  check('默认页眉 border = false（不自动添加分割线）', cfg.border === false, cfg)
  await p.evaluate(() => window.__kwebEd.beginHFInline('header', 0))
  await p.waitForTimeout(200)
  await p.locator('.hf-inline-edit').first().focus()
  await p.keyboard.type('abc')
  await p.waitForTimeout(250)
  const n0 = await p.locator('[data-hf-divider]').count()
  check('页眉输入文字后编辑态仍无分割线', n0 === 0, { n0 })
  await p.evaluate(() => window.__kwebEd.hfSetBorder({ border: true, borderStyle: 'single' }))
  await p.waitForTimeout(250)
  const n1 = await p.locator('[data-hf-divider]').count()
  check('显式设置线型后分割线正常出现', n1 >= 1, { n1 })
  await p.evaluate(() => window.__kwebEd.hfSetBorder({ border: false }))
  await p.waitForTimeout(250)
  const n2 = await p.locator('[data-hf-divider]').count()
  check('「删除横线」后分割线移除', n2 === 0, { n2 })
  await p.close()
}

check('无运行时错误', errs.length === 0, errs)
console.log(`\nRESULT ${pass}/${n} passed${fail ? `, ${fail} FAILED` : ''}`)
await browser.close()
process.exit(fail ? 1 : 0)
