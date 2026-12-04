import { exe, BASE_URL, fixture, shot } from './_env.mjs'
// 专项：自定义行距弹窗「类型」下拉菜单美化（2026-11-27）
//  ① 原生 select 已替换为统一样式的自定义触发器
//  ② 下拉面板复用 .dd-panel，位置/宽度跟随触发器，选项带选中态
//  ③ 切换类型同步数值默认值、点击外部/Esc 关闭，确认流程不受影响
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra); } else { fail++; console.log('FAIL', name, extra); } };

await page.locator('.toolbar button[title="行间距"]').click();
await page.locator('[data-panel="spacing"] .dd-item', { hasText: '其他(M)…' }).click();
await page.waitForTimeout(120);
ok('自定义行距弹窗打开', await page.locator('.dialog').isVisible());

const form = page.locator('.linespacing-form');
ok('类型不再使用原生 select', await form.locator('select').count() === 0);
const trigger = form.locator('.dialog-select');
const input = form.locator('input[type="number"]');
ok('触发器与数值框同高且均为 6px 圆角', await page.evaluate(() => {
  const a = document.querySelector('.dialog-select'), b = document.querySelector('.linespacing-form input');
  const ca = getComputedStyle(a), cb = getComputedStyle(b);
  return Math.abs(a.getBoundingClientRect().height - b.getBoundingClientRect().height) < 1
    && ca.borderTopLeftRadius === '6px' && cb.borderTopLeftRadius === '6px';
}));
ok('默认显示「倍数」', (await trigger.textContent()).trim() === '倍数');

await trigger.click();
await page.waitForTimeout(100);
const panel = page.locator('[data-panel="linespacing-type"]');
ok('点击后弹出统一样式下拉面板', await panel.isVisible()
  && (await panel.evaluate(el => el.classList.contains('dd-panel'))));
const align = await page.evaluate(() => {
  const b = document.querySelector('.dialog-select').getBoundingClientRect();
  const p = document.querySelector('[data-panel="linespacing-type"]').getBoundingClientRect();
  return { dx: Math.abs(p.left - b.left), dw: Math.abs(p.width - b.width), gap: Math.round(p.top - b.bottom) };
});
ok('面板左对齐、等宽并贴近触发器', align.dx < 1 && align.dw < 1 && align.gap >= 4 && align.gap <= 6, JSON.stringify(align));
ok('两项且首项选中', await panel.locator('.dd-item').count() === 2
  && await panel.locator('.dd-item.checked').textContent().then(t => t.includes('倍数')));

await panel.locator('.dd-item', { hasText: '固定值（磅）' }).click();
await page.waitForTimeout(80);
ok('选中固定值后回写类型与默认磅值', (await trigger.textContent()).includes('固定值（磅）')
  && await input.inputValue() === '28' && await panel.count() === 0);

await trigger.click();
await input.click();
await page.waitForTimeout(80);
ok('点击弹窗内其他控件关闭下拉', await page.locator('[data-panel="linespacing-type"]').count() === 0
  && await page.locator('.dialog').isVisible());

await trigger.click();
await page.keyboard.press('Escape');
await page.waitForTimeout(80);
ok('Esc 关闭下拉', await page.locator('[data-panel="linespacing-type"]').count() === 0);

await page.locator('.dialog .btn-primary').click();
await page.waitForTimeout(100);
ok('确定后弹窗关闭且无 JS 错误', await page.locator('.dialog').count() === 0 && errs.length === 0,
  errs.slice(0, 2).join(' | '));

await page.locator('.toolbar button[title="行间距"]').click();
await page.locator('[data-panel="spacing"] .dd-item', { hasText: '其他(M)…' }).click();
await page.locator('.dialog-select').click();
await page.waitForTimeout(100);
await page.screenshot({ path: shot('linespacing-select.png') });

console.log(`RESULT ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
