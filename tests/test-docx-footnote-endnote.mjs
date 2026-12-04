import { exe, BASE_URL, fixture } from './_env.mjs'
// sample.docx 的 "Footnotes & Endnotes" 段落里有两个引用标记。
// kdocs 渲染为「黑色小号上标 1 / i」，旧实现只认 footnoteReference（尾注 run 直接丢弃），
// 且把脚注画成 #1a5fb4 的 serif ① —— 字符、颜色、字体、字号全错。
import { chromium } from 'playwright-core'
import JSZip from 'jszip'
import fs from 'node:fs'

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

const info = await page.evaluate(() => {
  const ed = window.__kwebEd
  const para = ed.doc.body.find(b => (b.runs || []).some(r => r.t === 'fnref'))
  const refs = para ? para.runs.filter(r => r.t === 'fnref').map(r => ({
    fid: r.fid, kind: r.kind, mark: r.mark, vertAlign: r.vertAlign || null,
  })) : []
  // 正文里的两个引用标记按 y 定位（Footnotes 段所在页）。页脚脚注正文开头的
  // w:footnoteRef 自引用现在也会渲染为 data-fnref 的 1，不能混进来一起断言。
  const anchor = [...document.querySelectorAll('svg text')].find(t => t.textContent === 'Footnotes')
  const anchorY = anchor ? parseFloat(anchor.getAttribute('y') || '0') : null
  const texts = [...document.querySelectorAll('svg text[data-fnref]')]
    .filter(t => anchorY !== null && Math.abs(parseFloat(t.getAttribute('y') || '0') - anchorY) < 30)
    .map(t => ({
      text: t.textContent,
      fill: t.getAttribute('fill'),
      size: parseFloat(t.getAttribute('font-size') || '99'),
      y: parseFloat(t.getAttribute('y') || '0'),
      font: t.getAttribute('font-family') || '',
    }))
  return { refs, texts, anchorY: anchor ? parseFloat(anchor.getAttribute('y') || '0') : null }
})

check('识别出脚注与尾注两个引用', info.refs.length === 2, info.refs)
check('脚注引用 fid/kind/mark 正确', info.refs.some(r => r.fid === 'fn2' && r.kind === 'footnote' && r.mark === '1'), info.refs)
check('尾注引用 fid/kind/mark 正确', info.refs.some(r => r.fid === 'en2' && r.kind === 'endnote' && r.mark === 'i'), info.refs)
check('渲染出 1 与 i 两个上标标记', ['1', 'i'].every(m => info.texts.some(t => t.text === m)), info.texts)
check('标记为黑色（不再是蓝色 ①）', info.texts.length === 2 && info.texts.every(t => t.fill === '#000000' || t.fill === '#000'), info.texts)
check('没有蓝色 serif ① 残留', ![...info.texts].some(t => t.text.includes('①') || t.fill === '#1a5fb4'), info.texts)
check('标记字号为正文的 65% 左右（< 12px）', info.texts.length === 2 && info.texts.every(t => t.size > 6 && t.size < 12), info.texts)
check('标记基线高于正文基线（上标）', info.anchorY !== null && info.texts.length === 2 && info.texts.every(t => t.y < info.anchorY - 2), { texts: info.texts, anchorY: info.anchorY })
check('尾注内容不混入页脚脚注', await page.evaluate(() => {
  const ed = window.__kwebEd
  return !(ed.layout?.pages || []).some(p => (p.footnotes || []).some(fn => JSON.stringify(fn).includes('Endnotes are typically')))
}), {})

// —— 导出往返 ——
const OUT = '/tmp/kwdoc-footnote-endnote-roundtrip.docx'
const dlPromise = page.waitForEvent('download', { timeout: 20000 })
await page.locator('button[title="导出为 .docx"]').click()
const dl = await dlPromise
await dl.saveAs(OUT)
try {
  const zip = await JSZip.loadAsync(fs.readFileSync(OUT))
  const docXml = await zip.file('word/document.xml').async('string')
  check('导出保留 w:footnoteReference', /<w:footnoteReference w:id="2"\/>/.test(docXml), docXml.match(/<w:footnoteReference[^>]*>/g))
  check('导出写回 w:endnoteReference', /<w:endnoteReference w:id="2"\/>/.test(docXml), docXml.match(/<w:endnoteReference[^>]*>/g))
  const rels = await zip.file('word/_rels/document.xml.rels').async('string')
  check('导出含 endnotes.xml 关系', rels.includes('Target="endnotes.xml"'), rels.slice(0, 500))
  const enXml = await zip.file('word/endnotes.xml')?.async('string')
  check('导出含 endnotes.xml 正文', !!enXml && enXml.includes('<w:endnote w:id="2">'), (enXml || '').slice(0, 200))
  const ct = await zip.file('[Content_Types].xml').async('string')
  check('导出含 endnotes 内容类型', ct.includes('/word/endnotes.xml'), ct.slice(0, 500))
} catch (e) {
  check('解包导出文件', false, String(e).slice(0, 200))
}

// 重新导入导出文件，确认标记不退化
await page.setInputFiles('input[type=file][accept=".docx"]', OUT)
await page.waitForTimeout(2500)
const rt = await page.evaluate(() => {
  const ed = window.__kwebEd
  const para = ed.doc.body.find(b => (b.runs || []).some(r => r.t === 'fnref'))
  return para ? para.runs.filter(r => r.t === 'fnref').map(r => ({ kind: r.kind, mark: r.mark })) : []
})
check('再导入后两个标记仍为 1 / i', rt.length === 2 && rt.some(r => r.mark === '1') && rt.some(r => r.mark === 'i'), rt)

check('无运行时错误', errs.length === 0, errs.slice(0, 3))
try { fs.unlinkSync(OUT) } catch { /* 临时文件已清理 */ }
console.log(`\n=== ${pass} passed, ${fail} failed ===`)
await browser.close()
process.exit(fail ? 1 : 0)
