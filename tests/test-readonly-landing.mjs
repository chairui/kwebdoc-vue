// 展示页回归：红框按钮为「只读模式查看文档」，点击后直接用同域 sample.docx
// 打开，编辑器进入只读模式且加载出真实文档内容（不再依赖远程地址/代理）。
import { chromium } from 'playwright-core'
import { CHROMIUM_PATH, BASE_URL } from './_env.mjs'

const HOME = BASE_URL.split('#')[0] + '#/'
const browser = await chromium.launch({ executablePath: CHROMIUM_PATH })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const errors = []
page.on('pageerror', e => errors.push(String(e)))
let pass = 0, fail = 0
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('PASS', name, extra) }
  else { fail++; console.log('FAIL', name, extra) }
}
try {
  await page.goto(HOME, { waitUntil: 'networkidle' })
  const roadmap = page.locator('#roadmap')
  const hasRoadmap = await roadmap.count() === 1
  ok('宣传页显示下一步规划区块', hasRoadmap)
  const roadmapText = hasRoadmap ? await roadmap.innerText() : ''
  ok('规划含 WPS 文档与 Markdown 导出', roadmapText.includes('WPS') && roadmapText.includes('Markdown'))
  const btn = page.locator('#sample a.kw-btn-ghost')
  const text = (await btn.innerText()).trim()
  const href = await btn.getAttribute('href') || ''
  ok('按钮文案为只读模式查看文档', text === '只读模式查看文档', text)
  ok('链接指向同域 sample.docx', href.includes('documentUrl=') && href.includes('%2Fsample.docx') && !href.includes('calibre-ebook'), href)
  ok('链接带 readOnly=1', /[?&]readOnly=1(?:&|$)/.test(href), href)
  ok('按钮不再是下载链接', !(await btn.getAttribute('download')))

  await btn.click()
  await page.waitForFunction(() => {
    const ed = window.__kwebEd
    return !!ed && !!ed.layout && ed.layout.pages.length > 1
      && !document.body.innerText.includes('正在下载文档')
  }, null, { timeout: 120000 })
  const state = await page.evaluate(() => ({
    pages: window.__kwebEd.layout.pages.length,
    text: document.body.innerText.slice(0, 300),
    badge: !!document.querySelector('[data-testid="readonly-badge"]'),
  }))
  ok('同域文档成功导入（多页）', state.pages > 1, `pages=${state.pages}`)
  ok('导入内容为示例文档', state.text.includes('Demonstration of DOCX support'), state.text.slice(0, 80))
  ok('编辑按钮在只读模式禁用', await page.locator('button[data-menu-id="bold"]').first().isDisabled())
  ok('只读徽标显示', state.badge)
  const badgeInStatusbar = await page.evaluate(() => !!document.querySelector('[data-testid="readonly-badge"]')?.closest('.statusbar'))
  ok('只读徽标位于左下角状态栏', badgeInStatusbar)
  await page.locator('.statusbar .sb-outline').click()
  ok('只读模式可以打开大纲', await page.locator('.outline-panel').isVisible())
  await page.locator('[data-testid="find-entry"]').click()
  const replaceMenu = page.locator('[data-testid="menu-replace"]')
  ok('只读模式替换菜单显示且禁用', await replaceMenu.isVisible() && await replaceMenu.isDisabled())
  await page.locator('[data-testid="menu-find"]').click()
  await page.waitForSelector('[data-testid="find-panel"]')
  ok('只读模式查找面板不显示替换页签', await page.locator('[data-testid="tab-replace"]').count() === 0)
  await page.keyboard.press('Control+h')
  ok('只读模式替换快捷键不会打开替换页签', await page.locator('[data-testid="tab-replace"]').count() === 0 && await page.locator('[data-testid="replace-input"]').count() === 0)
  ok('无页面 JS 错误', errors.length === 0, errors.join(' | '))
} finally {
  await browser.close()
}
console.log(`RESULT ${pass}/${pass + fail} passed`)
if (fail) process.exit(1)
