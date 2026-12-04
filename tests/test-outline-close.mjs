import { exe, BASE_URL, fixture } from './_env.mjs'
// 大纲面板关闭按钮（参考 kdocs）：结构、样式、功能、状态栏按钮联动
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } })
const errs = []
page.on('pageerror', e => errs.push(String(e)))
await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)

let pass = 0, fail = 0
const ok = (name, cond, info) => {
  if (cond) { pass++; console.log(`  ok  ${name}`) }
  else { fail++; console.log(`FAIL  ${name}  ${info != null ? JSON.stringify(info) : ''}`) }
}

// ---------- 1. 打开大纲面板 ----------
await page.locator('.statusbar .sb-outline').click()
await page.waitForTimeout(250)
ok('大纲面板已打开', await page.evaluate(() => !!document.querySelector('.outline-panel')))

// ---------- 2. 关闭按钮结构与标题行 ----------
const head = await page.evaluate(() => {
  const panel = document.querySelector('.outline-panel')
  const head = panel.querySelector('.outline-head')
  const title = head && head.querySelector('.outline-title')
  const btn = head && head.querySelector('button.outline-close')
  const cs = btn ? getComputedStyle(btn) : null
  const hr = head ? head.getBoundingClientRect() : null
  const br = btn ? btn.getBoundingClientRect() : null
  const tr = title ? title.getBoundingClientRect() : null
  return {
    hasHead: !!head,
    isFirstChild: panel.firstElementChild === head,
    titleText: title ? title.textContent.trim() : null,
    hasBtn: !!btn,
    btnTitle: btn ? btn.getAttribute('title') : null,
    hasCloseIcon: !!(btn && btn.querySelector('i.ri-close-line')),
    bg: cs ? cs.backgroundColor : null,
    radius: cs ? cs.borderRadius : null,
    w: br ? Math.round(br.width) : null,
    h: br ? Math.round(br.height) : null,
    btnAtRight: hr && br ? (hr.right - br.right) < 16 : false,
    sameRow: hr && tr && br ? Math.abs((tr.top + tr.height / 2) - (br.top + br.height / 2)) < 10 : false,
    justify: head ? getComputedStyle(head).justifyContent : null,
  }
})
ok('标题行 .outline-head 存在且为面板首个子元素', head.hasHead && head.isFirstChild, head)
ok('标题文字为「大纲」', head.titleText === '大纲', head)
ok('标题行右侧有 .outline-close 按钮', head.hasBtn, head)
ok('按钮 title 为「关闭大纲」', head.btnTitle === '关闭大纲', head)
ok('按钮含 ri-close-line 关闭图标', head.hasCloseIcon, head)
ok('按钮浅灰圆角方块背景', head.bg === 'rgb(233, 235, 238)' && parseFloat(head.radius) >= 4, head)
ok('按钮尺寸约 28x28', head.w === 28 && head.h === 28, head)
ok('按钮位于标题行右端', head.btnAtRight, head)
ok('标题与按钮同一行居中对齐', head.sameRow, head)
ok('标题行两端对齐', /space-between/.test(head.justify || ''), head)

// ---------- 3. 点击关闭：面板消失 + 状态栏按钮 active 取消 ----------
await page.locator('.outline-panel button.outline-close').click()
await page.waitForTimeout(250)
const closed = await page.evaluate(() => ({
  panel: !!document.querySelector('.outline-panel'),
  open: window.__kwebEd ? undefined : undefined,
  active: document.querySelector('.statusbar .sb-outline').classList.contains('active'),
}))
ok('点击关闭按钮后面板消失', !closed.panel, closed)
ok('状态栏大纲按钮高亮态同步取消', !closed.active, closed)

// ---------- 4. 可再次打开 / 再关闭（幂等） ----------
await page.locator('.statusbar .sb-outline').click()
await page.waitForTimeout(200)
ok('再次点击状态栏按钮可重新打开', await page.evaluate(() => !!document.querySelector('.outline-panel')))
await page.locator('.outline-panel button.outline-close').click()
await page.waitForTimeout(200)
ok('关闭按钮可重复工作', await page.evaluate(() => !document.querySelector('.outline-panel')))

ok('无 pageerror', errs.length === 0, errs.slice(0, 3))
console.log(`\nRESULT ${pass}/${pass + fail} passed`)
await browser.close()
process.exit(fail ? 1 : 0)
