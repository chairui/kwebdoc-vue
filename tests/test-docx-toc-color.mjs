import { exe, BASE_URL, fixture } from './_env.mjs'
// 目录里的内部锚点链接（TOC 项）显示为黑色正文、无下划线。
// DOCX 目录文字 run 带 rStyle=Hyperlink（w:color=0000FF + w:u=single），
// 旧实现无条件套用，导致目录变蓝色带下划线；kdocs 只对外部 r:id 超链接套该样式。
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
  const names = ['Inline formatting', 'Fun with fonts', 'Paragraph level formatting']
  const toc = {}
  for (const name of names) {
    const pa = ed.doc.body.find(b => b.tocAnchor && b.runs?.some(r => r.text === name))
    const r = pa?.runs.find(r => r.text === name)
    toc[name] = r ? { color: r.color, underline: !!r.underline, italic: !!r.italic,
      keys: Object.keys(r).filter(k => /^_(fromHyperlink|colorExplicit|underlineExplicit)$/.test(k)) } : null
  }
  const svg = {}
  for (const name of names) {
    const t = [...document.querySelectorAll('svg text[data-toc]')].find(x => (x.textContent || '').startsWith(name))
    svg[name] = t ? { fill: t.getAttribute('fill'), deco: t.getAttribute('text-decoration'), fs: t.getAttribute('font-style') } : null
  }
  // 正文里的着色文字（如 "blue" run 的 #0070C0）不能被误清
  const colored = [...ed.doc.body.flatMap(p => p.runs || [])].filter(r => r.color && r.color !== '#000000').length
  // Links 段：外部 r:id 超链接与内联 w:anchor 链接都应保留蓝色下划线。
  // 旧实现只看「段落里有一个 anchor」，把整段当目录并清掉两个链接样式。
  const linksPara = ed.doc.body.find(p => p.runs?.some(r => r.text === 'calibre download page'))
  const linkRuns = {
    external: linksPara?.runs.find(r => r.text === 'calibre download page'),
    internal: linksPara?.runs.find(r => r.text === 'paragraph level formatting'),
  }
  const linkSvg = {}
  for (const [k, text] of [['external', 'calibre download page'], ['internal', 'paragraph level formatting']]) {
    const t = [...document.querySelectorAll('svg text')].find(x => x.textContent === text)
    linkSvg[k] = t ? { fill: t.getAttribute('fill'), deco: t.getAttribute('text-decoration') } : null
  }
  return { toc, svg, colored, linksParagraphToc: linksPara?.tocAnchor || null, linkRuns, linkSvg }
})

const names = ['Inline formatting', 'Fun with fonts', 'Paragraph level formatting']
check('目录项 run 的 Hyperlink 蓝色被清除', names.every(k => !d.toc[k]?.color), d.toc)
check('目录项 run 的下划线被清除', names.every(k => d.toc[k]?.underline === false), d.toc)
check('目录项 run 的斜体保留', names.every(k => d.toc[k]?.italic === true), d.toc)
check('导入临时标记已清理', names.every(k => d.toc[k]?.keys.length === 0), d.toc)
check('目录 SVG 不是蓝色', names.every(k => d.svg[k]?.fill !== '#0000FF'), d.svg)
check('目录 SVG 为黑色', names.every(k => d.svg[k]?.fill === '#000000' || d.svg[k]?.fill == null), d.svg)
check('目录 SVG 无下划线', names.every(k => !d.svg[k]?.deco || d.svg[k].deco === 'none'), d.svg)
check('正文着色文字未被误清', d.colored > 0, d.colored)
check('Links 段不被误判为目录项', d.linksParagraphToc === null, d.linksParagraphToc)
check('外部超链接保留 href 与蓝色下划线',
  d.linkRuns.external?.href === 'http://calibre-ebook.com/download' &&
  d.linkRuns.external?.color === '#0000FF' && d.linkRuns.external?.underline === true, d.linkRuns.external)
check('内联锚点链接保留蓝色下划线',
  d.linkRuns.internal?.linkAnchor === '_Paragraph_level_formatting' &&
  d.linkRuns.internal?.color === '#0000FF' && d.linkRuns.internal?.underline === true, d.linkRuns.internal)
check('链接 SVG 渲染为蓝色下划线',
  ['external', 'internal'].every(k => d.linkSvg[k]?.fill === '#0000FF' && d.linkSvg[k]?.deco === 'underline'), d.linkSvg)
check('无运行时错误', errs.length === 0, errs.slice(0, 3))

await browser.close()
console.log(`\n=== ${pass} passed, ${fail} failed ===`)
process.exit(fail ? 1 : 0)
