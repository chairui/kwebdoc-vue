import { exe, BASE_URL } from './_env.mjs'
import { chromium } from 'playwright-core'

// 专项：config.json 的 readOnly=true 生效
//  ① 显示「只读」标记
//  ② 引擎实例进入只读
//  ③ 键盘输入不改变正文
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
const errs = []
page.on('pageerror', e => errs.push(String(e)))

await page.route('**/config.json', (route) => route.fulfill({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({ language: 'zh-CN', readOnly: true, menus: {} }),
}))
await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.waitForSelector('[data-testid="readonly-badge"]', { timeout: 10000 })

let pass = 0, fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name, extra) }
  else { fail++; console.log('FAIL', name, extra) }
}

ok('显示只读标记', (await page.locator('[data-testid="readonly-badge"]').innerText()) === '只读')
const engineReadOnly = await page.evaluate(() => !!(window.__kwebEd && window.__kwebEd.readOnly))
ok('引擎实例进入只读', engineReadOnly)

const before = await page.locator('body').innerText()
await page.locator('textarea.ime').first().click({ force: true })
await page.keyboard.type('READONLY_TEST')
await page.waitForTimeout(300)
const after = await page.locator('body').innerText()
ok('键盘输入被拦截', before === after)

ok('无页面错误', errs.length === 0, errs.slice(0, 2).join(' | '))
await browser.close()
console.log(`RESULT ${pass}/${pass + fail} passed`)
process.exit(fail ? 1 : 0)
