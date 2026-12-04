import { exe, BASE_URL } from './_env.mjs'
// kdocs 风格「上标/下标」下拉：菜单外观、命令 toggle、渲染缩放与按钮状态回归
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } })
const errs = []
page.on('pageerror', e => errs.push(String(e)))
let n = 0, pass = 0, fail = 0
const check = (name, cond, detail) => {
  n++
  if (cond) { pass++; console.log('PASS', name) }
  else { fail++; console.log('FAIL', name, JSON.stringify(detail)) }
}

await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await page.waitForFunction(() => !!window.__kwebEd && (window.__kwebEd.layout?.pages?.length || 0) > 0, null, { timeout: 30000 })
await page.evaluate(() => {
  const ed = window.__kwebEd
  ed.doc.body = [{ uid: 9001, type: 'p', runs: [{ t: 'text', text: 'X2 测试' }], indent: 0, lineSpacing: 1 }]
  ed.loadDoc(ed.doc)
})
await page.waitForTimeout(300)

const entry = page.locator('.toolbar .dd-btn[title="上标/下标"]')
check('工具栏存在上标/下标下拉入口', await entry.count() === 1)
await entry.click({ force: true })
await page.waitForTimeout(150)
const panel = page.locator('[data-panel="va"]')
check('点击后弹出上标/下标菜单', await panel.isVisible())
const itemTexts = await panel.locator('.va-item').allTextContents()
check('菜单两项为「上标」「下标」', itemTexts.join('|').includes('上标') && itemTexts.join('|').includes('下标'), itemTexts)
const glyphs = await panel.locator('.va-glyph').evaluateAll(els => els.map(e => e.innerHTML))
check('图标为 X² / X₂（sup/sub 字形）', glyphs.length === 2 && glyphs[0].includes('<sup>') && glyphs[1].includes('<sub>'), glyphs)

const select = () => page.evaluate(() => {
  const ed = window.__kwebEd
  ed.setSel({ pid: 9001, off: 0 }, { pid: 9001, off: 2 })
})
const apply = async (testid) => {
  await select()
  await page.waitForTimeout(120)
  if (await page.locator('[data-panel="va"]').count() === 0) {
    await entry.click({ force: true })
    await page.waitForTimeout(120)
  }
  await page.locator(`[data-testid="${testid}"]`).click({ force: true })
  await page.waitForTimeout(250)
}
const snap = () => page.evaluate(() => {
  const ed = window.__kwebEd
  const runs = ed.doc.body[0].runs.filter(r => (r.text || '').length)
  const va = (runs.find(r => (r.text || '').startsWith('X')) || {}).vertAlign || null
  const texts = [...document.querySelectorAll('svg text')]
  const t = texts.find(e => (e.textContent || '').startsWith('X2'))
  const body = texts.find(e => (e.textContent || '').includes('测试'))
  return {
    va,
    runCount: runs.length,
    font: t ? t.getAttribute('font-size') : null,
    bodyFont: body ? body.getAttribute('font-size') : null,
    y: t ? parseFloat(t.getAttribute('y')) : null,
    bodyY: body ? parseFloat(body.getAttribute('y')) : null,
    btnOn: !!document.querySelector('.toolbar .dd-btn[title="上标/下标"].on'),
    checked: [...document.querySelectorAll('[data-panel="va"] .va-item.checked')].map(e => e.textContent.trim()),
  }
})

await apply('menu-superscript')
let s = await snap()
check('点击「上标」后选中 run.vertAlign=super', s.va === 'super', s)
check('上标字形按 65% 缩放渲染', s.font && s.bodyFont && parseFloat(s.font) < parseFloat(s.bodyFont), s)
check('上标基线高于正文', s.y != null && s.bodyY != null && s.y < s.bodyY, s)
check('按钮进入激活态', s.btnOn, s)

// 再次点同一项取消
await apply('menu-superscript')
s = await snap()
check('再次点「上标」恢复正文（toggle）', s.va === null, s)

await apply('menu-subscript')
s = await snap()
check('点击「下标」后 run.vertAlign=sub', s.va === 'sub', s)
check('下标字形按 65% 缩放渲染', s.font && s.bodyFont && parseFloat(s.font) < parseFloat(s.bodyFont), s)
check('下标基线低于正文', s.y != null && s.bodyY != null && s.y > s.bodyY, s)

// 打开菜单检查 checked 态
await entry.click({ force: true })
await page.waitForTimeout(150)
s = await snap()
check('菜单标记当前下标为 checked', s.checked.some(t => t.includes('下标')), s)

// 切回上标：与下标互斥
await page.locator('[data-testid="menu-superscript"]').click({ force: true })
await page.waitForTimeout(250)
await select()
s = await snap()
check('下标→上标互斥切换', s.va === 'super', s)

check('无运行时错误', errs.length === 0, errs.slice(0, 3))
console.log(`\n=== ${pass} passed, ${fail} failed ===`)
await browser.close()
process.exit(fail ? 1 : 0)
