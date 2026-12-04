import { exe, BASE_URL, fixture } from './_env.mjs'
// 状态栏布局回归：大纲左下 / 自动保存靠左 / 缩放右下 / 工具栏居中
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } })
const errs = []
page.on('pageerror', e => errs.push(String(e)))
await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)

let pass = 0, fail = 0
const ok = (name, cond, info) => {
  if (cond) { pass++; console.log(`  ok  ${name}`) }
  else { fail++; console.log(`FAIL  ${name}  ${info != null ? JSON.stringify(info) : ''}`) }
}

// ---------- 1. 结构 ----------
const structure = await page.evaluate(() => ({
  toolbarHasOutline: !!document.querySelector('.toolbar button[title="大纲面板"]'),
  toolbarHasZoom: !!document.querySelector('.toolbar button[title="缩小"]') || !!document.querySelector('.toolbar button[title="放大"]'),
  toolbarHasTrright: !!document.querySelector('.toolbar .tgroup.tright'),
  sbOutline: !!document.querySelector('.statusbar button.sb-outline'),
  sbSave: !!document.querySelector('.statusbar .st-save'),
  sbZoom: !!document.querySelector('.statusbar .sb-zoom'),
  zoomInSb: !!document.querySelector('.statusbar .sb-zoom button[title="放大"]'),
  zoomOutSb: !!document.querySelector('.statusbar .sb-zoom button[title="缩小"]'),
  zoomLabelSb: document.querySelector('.statusbar .sb-zoom .zoom-label')?.textContent || null,
  justify: getComputedStyle(document.querySelector('.toolbar')).justifyContent,
}))
ok('工具栏已移除大纲按钮', !structure.toolbarHasOutline, structure)
ok('工具栏已移除缩放按钮', !structure.toolbarHasZoom, structure)
ok('工具栏已无 tright 组', !structure.toolbarHasTrright, structure)
ok('状态栏左下角有大纲按钮', structure.sbOutline, structure)
ok('状态栏有自动保存文字', structure.sbSave, structure)
ok('状态栏右下角有缩放控件', structure.sbZoom && structure.zoomInSb && structure.zoomOutSb, structure)
ok('缩放百分比在状态栏', /%$/.test(structure.zoomLabelSb || ''), structure)
ok('工具栏按钮居中', /center/.test(structure.justify), structure.justify)

// ---------- 2. 顺序：大纲在自动保存之前，自动保存在缩放之前 ----------
const order = await page.evaluate(() => {
  const sb = document.querySelector('.statusbar')
  const kids = [...sb.children]
  const idx = s => kids.findIndex(k => k.matches(s) || k.querySelector(s))
  return {
    outline: idx('.sb-outline'), save: idx('.st-save'), zoom: idx('.sb-zoom'),
    saveMarginLeft: getComputedStyle(document.querySelector('.st-save')).marginLeft,
    zoomMarginLeft: getComputedStyle(document.querySelector('.sb-zoom')).marginLeft,
    zoomRightGap: Math.round(sb.getBoundingClientRect().right - document.querySelector('.sb-zoom').getBoundingClientRect().right),
  }
})
ok('大纲在状态栏最前', order.outline === 0, order)
ok('自动保存在大纲之后', order.save > order.outline, order)
ok('自动保存不再靠右(margin-left:auto)', order.saveMarginLeft === '0px', order)
ok('缩放控件靠右（贴近状态栏右端）', order.zoom > order.save && order.zoomRightGap <= 24, order)

// ---------- 3. 水平位置：大纲贴左、缩放贴右 ----------
const pos = await page.evaluate(() => {
  const sb = document.querySelector('.statusbar').getBoundingClientRect()
  const o = document.querySelector('.sb-outline').getBoundingClientRect()
  const z = document.querySelector('.sb-zoom').getBoundingClientRect()
  return { sbL: sb.left, sbR: sb.right, oL: o.left, zR: z.right }
})
ok('大纲按钮贴状态栏左端', pos.oL - pos.sbL < 20, pos)
ok('缩放控件贴状态栏右端', pos.sbR - pos.zR < 20, pos)

// ---------- 4. 功能 ----------
await page.locator('.statusbar .sb-outline').click()
await page.waitForTimeout(250)
const outlineOpen = await page.evaluate(() => ({
  panel: !!document.querySelector('.outline-panel'),
  active: document.querySelector('.statusbar .sb-outline').classList.contains('active'),
}))
ok('点击左下大纲按钮打开大纲面板', outlineOpen.panel, outlineOpen)
ok('大纲按钮高亮态跟随', outlineOpen.active, outlineOpen)
await page.locator('.statusbar .sb-outline').click()
await page.waitForTimeout(200)
ok('再次点击关闭大纲面板', await page.evaluate(() => !document.querySelector('.outline-panel')))

const before = await page.evaluate(() => window.__kwebEd.zoom)
await page.locator('.statusbar .sb-zoom button[title="放大"]').click()
await page.waitForTimeout(200)
const after = await page.evaluate(() => ({
  zoom: window.__kwebEd.zoom,
  label: document.querySelector('.statusbar .sb-zoom .zoom-label').textContent,
}))
ok('右下放大按钮生效', Math.abs(after.zoom - before - 0.1) < 0.001, { before, after })
ok('缩放百分比同步更新', after.label === Math.round(after.zoom * 100) + '%', after)
await page.locator('.statusbar .sb-zoom button[title="缩小"]').click()
await page.waitForTimeout(150)

ok('无 pageerror', errs.length === 0, errs.slice(0, 3))
console.log(`\nRESULT ${pass}/${pass + fail} passed`)
await browser.close()
process.exit(fail ? 1 : 0)
