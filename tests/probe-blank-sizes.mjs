import { exe, BASE_URL } from './_env.mjs'
import { chromium } from 'playwright-core'

// 临时探针：空白文档正文/页眉/页脚默认字号 + 编辑态几何
const b = await chromium.launch({ executablePath: exe })
const p = await b.newPage({ viewport: { width: 1400, height: 1000 } })
const errs = []
p.on('pageerror', e => errs.push(String(e)))
await p.goto(BASE_URL, { waitUntil: 'networkidle' })
await p.waitForFunction(() => !!window.__kwebEd, null, { timeout: 30000 })
await p.waitForTimeout(400)

const read = () => p.evaluate(() => {
  const ed = window.__kwebEd
  const pg = ed.layout.pages[0]
  const box = document.querySelector('.hf-inline-edit')
  const pr = ed.renderer.pageEls[0].getBoundingClientRect()
  const out = {
    pw: pg.w, ph: pg.h, m: { ...pg.margins },
    doc: {
      header: JSON.parse(JSON.stringify(ed.doc.header || {})),
      footer: JSON.parse(JSON.stringify(ed.doc.footer || {})),
      body: JSON.parse(JSON.stringify((ed.doc.body || []).slice(0, 3))),
    },
    headLines: (pg.headLines || []).map(l => ({ h: l.height, runs: (l.runs || []).map(r => r.text) })),
    footLines: (pg.footLines || []).map(l => ({ h: l.height, runs: (l.runs || []).map(r => r.text) })),
    ui: { fontSize: document.querySelector('[class*="size"]')?.textContent?.slice(0, 30) },
  }
  if (box) {
    const r = box.getBoundingClientRect(), cs = getComputedStyle(box)
    out.box = { x: r.x - pr.x, y: r.y - pr.y, w: r.width, h: r.height }
    out.style = { top: box.style.top, minHeight: box.style.minHeight, paddingTop: cs.paddingTop, fontSize: cs.fontSize, lineHeight: cs.lineHeight, textAlign: cs.textAlign }
  }
  return out
})

console.log('=== 初始（未进编辑态）===')
const d0 = await read()
console.log(JSON.stringify({ pw: d0.pw, ph: d0.ph, m: d0.m, header: d0.doc.header, footer: d0.doc.footer, headLines: d0.headLines, footLines: d0.footLines }, null, 2).slice(0, 5000))

await p.evaluate(() => window.__kwebEd.beginHFInline('header', 0))
await p.waitForTimeout(250)
const dh = await read()
console.log('=== 页眉编辑态 ===')
console.log(JSON.stringify({ box: dh.box, style: dh.style }, null, 2))

await p.evaluate(() => window.__kwebEd.endHFInline(true))
await p.waitForTimeout(150)
await p.evaluate(() => window.__kwebEd.beginHFInline('footer', 0))
await p.waitForTimeout(250)
const df = await read()
console.log('=== 页脚编辑态 ===')
console.log(JSON.stringify({ box: df.box, style: df.style, footLines: df.footLines, footer: df.doc.footer }, null, 2).slice(0, 4000))

// 输入 123 后的墨迹
await p.locator('.hf-inline-edit').first().focus()
await p.keyboard.type('123')
await p.waitForTimeout(250)
const ink = await p.evaluate(() => {
  const ed = window.__kwebEd, box = document.querySelector('.hf-inline-edit')
  const pr = ed.renderer.pageEls[0].getBoundingClientRect()
  const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
  const tn = w.nextNode()
  if (!tn || !(tn.nodeValue || '').length) return null
  const rg = document.createRange(); rg.setStart(tn, 0); rg.setEnd(tn, 1)
  const q = rg.getBoundingClientRect()
  return { x: q.x - pr.x, y: q.y - pr.y, w: q.width, h: q.height, text: box.textContent }
})
console.log('=== 页脚输入 123 首字墨迹 ===')
console.log(JSON.stringify(ink))
console.log('ERRS', JSON.stringify(errs.slice(0, 5)))
await p.screenshot({ path: '/tmp/local-footer-edit.png' })
await b.close()
