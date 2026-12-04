import { exe, BASE_URL } from './_env.mjs'
import { chromium } from 'playwright-core'

// 中文输入法专项：首个拼音按键的 keydown 发生在 compositionstart 之前。
// 旧逻辑在 keydown 直接 typeText(e.key)，导致输入“中文输入法”变成“z中文输入法”。
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
const errs = []
page.on('pageerror', e => errs.push(String(e)))
page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('console: ' + m.text()); })
await page.goto(BASE_URL, { waitUntil: 'networkidle' })
await page.waitForFunction(() => !!window.__kwebEd, null, { timeout: 20000 })
await page.waitForTimeout(300)

let pass = 0, fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name, extra) }
  else { fail++; console.log('FAIL', name, extra) }
}
const textOf = () => page.evaluate(() => {
  const ed = window.__kwebEd
  return ed.doc.body.map(p => (p.runs || []).map(r => r.text || '').join('')).join('\n')
})
async function seed(uid) {
  await page.evaluate((id) => {
    const ed = window.__kwebEd
    ed.doc.body = [{ uid: id, type: 'p', align: 'left', indent: 0,
      runs: [{ t: 'text', text: '', size: 10.5 }] }]
    ed.applyCaret({ pid: id, off: 0 }, false)
    ed.relayout()
    ed.ime.focus({ preventScroll: true })
  }, uid)
  await page.waitForTimeout(50)
}
async function compose({ key = 'z', pinyin = 'z', data }) {
  return page.evaluate(({ key, pinyin, data }) => {
    const ime = window.__kwebEd.ime
    ime.dispatchEvent(new KeyboardEvent('keydown', {
      key, code: key.length === 1 ? 'Key' + key.toUpperCase() : 'Process',
      keyCode: 229, which: 229, isComposing: false, bubbles: true, cancelable: true
    }))
    ime.dispatchEvent(new CompositionEvent('compositionstart', { data: '', bubbles: true }))
    ime.dispatchEvent(new CompositionEvent('compositionupdate', { data: pinyin, bubbles: true }))
    ime.dispatchEvent(new CompositionEvent('compositionend', { data, bubbles: true }))
  }, { key, pinyin, data })
}

await seed(991001)
await compose({ pinyin: 'zhong', data: '中文输入法' })
await page.waitForTimeout(100)
ok('中文输入法首字母不泄漏', (await textOf()) === '中文输入法', JSON.stringify(await textOf()))

await page.evaluate(() => {
  const ime = window.__kwebEd.ime
  ime.value = '中文输入法'
  const ev = new InputEvent('input', { bubbles: true })
  // Chromium 的 synthetic InputEvent 不总把 inputType 带入 init，显式补上
  Object.defineProperty(ev, 'inputType', { value: 'insertFromComposition' })
  ime.dispatchEvent(ev)
})
await page.waitForTimeout(50)
ok('compositionend 后的 input 不重复插入', (await textOf()) === '中文输入法', JSON.stringify(await textOf()))

await seed(991002)
await page.waitForTimeout(20)
await compose({ key: 'Process', pinyin: 'wen', data: '中文' })
await page.waitForTimeout(100)
ok('后续输入法组合可正常提交', (await textOf()) === '中文', JSON.stringify(await textOf()))

await seed(991003)
await page.keyboard.type('hello')
await page.waitForTimeout(100)
ok('英文输入保持正常', (await textOf()) === 'hello', JSON.stringify(await textOf()))

ok('无页面脚本错误', errs.length === 0, errs.join(' | '))
console.log(`===== ${pass} 通过 / ${fail} 失败 =====`)
await browser.close()
process.exit(fail ? 1 : 0)
