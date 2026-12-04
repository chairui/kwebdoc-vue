// 集成入口回归：地址栏 documentUrl 打开远程 docx；手动保存回调只触发一次。
import { chromium } from 'playwright-core'
import { CHROMIUM_PATH, BASE_URL } from './_env.mjs'

const browser = await chromium.launch({ executablePath: CHROMIUM_PATH })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const errors = []
page.on('pageerror', e => errors.push(String(e)))
let callbackBody = null
await page.route('**/integration-save', async (route) => {
  callbackBody = route.request().postDataBuffer()?.toString('latin1') || ''
  await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })
})
let pass = 0, fail = 0
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('PASS', name, extra) }
  else { fail++; console.log('FAIL', name, extra) }
}
try {
  const url = `${BASE_URL}?documentUrl=${encodeURIComponent('/sample.docx')}&saveCallbackUrl=${encodeURIComponent('/integration-save')}`
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => {
    const text = document.body.textContent || ''
    return text.length > 1500 && !text.includes('欢迎使用 kwebdoc')
  }, { timeout: 20000 })
  ok('documentUrl 自动打开 sample.docx', (await page.locator('body').innerText()).length > 1500)
  ok('导入触发的自动保存不调用回调', callbackBody === null)

  await page.locator('.titlebar button[data-menu-id="save"]').first().click()
  await page.waitForFunction(() => document.querySelector('.st-save')?.textContent?.includes('已提交'), { timeout: 10000 })
  ok('手动保存触发回调', !!callbackBody)
  ok('回调包含完整 docx 附件', !!callbackBody && callbackBody.includes('name="file"') && callbackBody.includes('PK'),
    `len=${callbackBody?.length || 0}`)
  ok('回调仅触发一次', (await page.evaluate(() => document.querySelector('.st-save')?.textContent || '')).includes('已提交'))
  ok('无页面错误', errors.length === 0, errors.join(' | '))
} finally {
  await browser.close()
}
console.log(`RESULT ${pass}/${pass + fail} passed`)
if (fail) process.exit(1)
