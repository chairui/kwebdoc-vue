// 回归：页面滚动后浮层菜单遮挡页面时，快速连点菜单按钮不得丢失编辑区选区。
// 根因：window 级 mouseup 的连击自检测原先不检查事件目标，只按坐标 pageFrame/pageHit
// 命中页面。滚动后菜单按钮的视口坐标落进页面矩形 → 连点被计成三击选段 → 覆盖原选区。
// 修复：_pointerOnEditor() 同时校验 e.target 在编辑区内、且坐标未被可见浮层遮挡。
import { exe, BASE_URL } from './_env.mjs'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
const errs = []
page.on('pageerror', e => errs.push(String(e)))
await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.waitForFunction(() => !!window.__kwebEd, null, { timeout: 15000 })
await page.waitForTimeout(300)

let pass = 0, fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name, extra) }
  else { fail++; console.log('FAIL', name, extra) }
}

const readSel = () => page.evaluate(() => {
  const ed = window.__kwebEd
  const s = ed.sel || {}
  return [s.anchorPid, s.anchorOff, s.focusPid, s.focusOff,
    typeof ed.hasSelection === 'function' ? ed.hasSelection() : null]
})
const readSize = () => page.evaluate(() => window.__kwebEd.doc.body[1].runs[0].size ?? 12)

// 造一份足够长的文档，保证 viewport 可滚动
await page.evaluate(() => {
  const ed = window.__kwebEd
  const paras = []
  for (let i = 1; i <= 60; i++) {
    paras.push({ uid: 10000 + i, type: 'p', align: 'left', indent: 0,
      runs: [{ t: 'text', text: `第 ${i} 段 滚动穿透测试文本内容 ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789`, size: 12, bold: false, italic: false }] })
  }
  ed.doc.body = paras
  ed.relayout()
})
await page.waitForTimeout(150)

// 用真实交互建立选区：点击正文 + Shift+Right 扩选
const pos = await page.evaluate(() => {
  const ed = window.__kwebEd
  const r = ed.renderer.pageEls?.[0].getBoundingClientRect()
  return { x: r.left + 100, y: r.top + 130 }
})

// 先确认「三击选段」功能正常（滚动前坐标有效），保证修复没有误伤连击自检测
await page.mouse.click(pos.x + 60, pos.y, { clickCount: 3, delay: 80 })
await page.waitForTimeout(120)
const tri = await readSel()
ok('正文三击选段仍然生效', tri[1] === 0 && tri[3] > 20, JSON.stringify(tri))

// 用真实交互重新建立选区：点击正文 + Shift+Right 扩选
await page.mouse.click(pos.x, pos.y)
await page.waitForTimeout(60)
for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowRight')
await page.waitForTimeout(60)
const sel0 = await readSel()
ok('初始已建立非折叠选区', sel0[4] === true && sel0[1] !== sel0[3], JSON.stringify(sel0))

// 滚动，让页面内容进入工具栏/下拉会覆盖的区域
await page.evaluate(() => { const vp = document.querySelector('#viewport'); vp.scrollTop = 620; vp.dispatchEvent(new Event('scroll')) })
await page.waitForTimeout(200)

// 确认 bug 触发条件成立：菜单按钮中心坐标确实落进某个页面矩形内
const covered = await page.evaluate(() => {
  const ed = window.__kwebEd
  const btn = document.querySelector('.toolbar button.fs-step-btn')
  if (!btn) return false
  const r = btn.getBoundingClientRect()
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2
  return (ed.renderer.pageEls || []).some(p => {
    const q = p.getBoundingClientRect()
    return cx >= q.left && cx <= q.right && cy >= q.top && cy <= q.bottom
  })
})
ok('滚动后字号按钮坐标落入页面矩形（bug 触发条件成立）', covered === true)

// 打开字号下拉浮层（fixed，会遮住页面上方的滚动内容）
const sizeBtn = page.locator('.toolbar .dd-btn.size-btn').first()
ok('存在字号下拉按钮', await sizeBtn.count() === 1)
if (await sizeBtn.count()) {
  await sizeBtn.click()
  await page.waitForTimeout(150)
  ok('字号下拉面板已展开并遮挡页面', await page.evaluate(() => {
    const p = document.querySelector('.dd-panel[data-panel="size"]')
    return !!p && p.getBoundingClientRect().height > 100
  }))
}

const selBefore = await readSel()
const sizeBefore = await readSize()

// 快速连续点击「增大字号」6 次（零间隔，模拟用户连点菜单按钮）
const inc = page.locator('.toolbar button.fs-step-btn').first()
const box = await inc.boundingBox()
ok('增大字号按钮可定位', !!box)
if (box) {
  for (let i = 0; i < 6; i++) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}
await page.waitForTimeout(200)

const selAfter = await readSel()
const sizeAfter = await readSize()
ok('连点菜单按钮后选区完全不变', JSON.stringify(selAfter) === JSON.stringify(selBefore),
  `before=${JSON.stringify(selBefore)} after=${JSON.stringify(selAfter)}`)
ok('连点菜单按钮后字号仍正常递增', sizeAfter > sizeBefore,
  `${sizeBefore} -> ${sizeAfter}`)

ok('无页面错误', errs.length === 0, errs.join(' | '))
console.log(`RESULT ${pass}/${pass + fail} passed`)
await browser.close()
process.exit(fail ? 1 : 0)
