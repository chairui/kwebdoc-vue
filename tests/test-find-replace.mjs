import { exe, BASE_URL, fixture, shot } from './_env.mjs'
// 回归：kdocs 风格查找替换——入口/快捷键/4 选项/计数/高亮/导航/替换
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));

let pass = 0, fail = 0;
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log('  OK  ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
const count = () => page.locator('[data-testid="find-count"] b').textContent();
const texts = () => page.evaluate(() => window.__kwebEd.doc.body.map(b => (b.runs || []).map(r => r.text || '').join('')).join('|'));
const setQuery = async (q) => page.locator('[data-testid="find-input"]').fill(q);

await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.__kwebEd, null, { timeout: 20000 });

// 注入固定测试文档
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const proto = ed.doc.body.find(b => b.type === 'p');
  const lines = [
    '苹果 Apple apple 苹果',
    'APPLE 与 apple 不同',
    'apples pineapple apple',
    'ＡＢＣ 全角 ABC 半角',
    '第一章 概述',
    '第二章 详情',
    '模糊测试：顺序包含即可',
  ];
  ed.doc.body = lines.map((t, i) => ({ ...proto, uid: 90000 + i, runs: [{ ...(proto.runs[0] || {}), t: 'text', text: t }] }));
  ed.loadDoc(ed.doc);
});

console.log('--- 入口与快捷键 ---');
await page.keyboard.press('Control+f');
await page.waitForSelector('[data-testid="find-panel"]');
ok('Ctrl+F 打开查找面板', true);
ok('默认打开查找 Tab', await page.locator('[data-testid="tab-find"]').evaluate(el => el.classList.contains('on')));
await page.keyboard.press('Escape');
await page.locator('[data-testid="find-entry"]').click();
await page.locator('[data-testid="menu-replace"]').click();
ok('菜单打开替换面板', await page.locator('[data-testid="tab-replace"]').evaluate(el => el.classList.contains('on')));
await page.locator('[data-testid="tab-find"]').click();

console.log('--- 基础查找 / 计数 / 高亮 / 导航 ---');
await setQuery('苹果');
ok('中文重复词计数 2', await count() === '2', await count());
ok('结果列表 2 项', await page.locator('[data-testid="find-result"]').count() === 2);
await page.screenshot({ path: shot('find-replace-panel.png') });
const rects = await page.locator('svg g[data-find-highlight] rect').count();
ok('SVG 淡黄高亮已绘制', rects >= 2, String(rects));
await page.locator('[data-testid="find-next"]').click();
ok('下一项切换当前命中', await page.locator('[data-testid="find-result"].on .fp-idx').textContent() === '2');
await page.locator('[data-testid="find-prev"]').click();
ok('上一项循环回绕', await page.locator('[data-testid="find-result"].on .fp-idx').textContent() === '1');

console.log('--- 四个选项 ---');
await setQuery('apple');
const insensitive = await count();
await page.locator('[data-testid="opt-case"]').check();
const sensitive = await count();
ok('区分大小写减少命中', Number(sensitive) < Number(insensitive), `${insensitive} -> ${sensitive}`);
await page.locator('[data-testid="opt-case"]').uncheck();
await page.locator('[data-testid="opt-word"]').check();
const whole = await count();
ok('全字匹配排除 apples/pineapple', Number(whole) < Number(insensitive), `${insensitive} -> ${whole}`);
await page.locator('[data-testid="opt-word"]').uncheck();
await setQuery('ABC');
const defaultWidth = await count();
await page.locator('[data-testid="opt-width"]').check();
const ignoreWidth = await count();
ok('忽略全/半角增加命中', Number(ignoreWidth) > Number(defaultWidth), `${defaultWidth} -> ${ignoreWidth}`);
await page.locator('[data-testid="opt-width"]').uncheck();
await setQuery('第*章');
const noWild = await count();
await page.locator('[data-testid="opt-wildcard"]').check();
const withWild = await count();
ok('通配符 * 生效', Number(withWild) === 2 && Number(noWild) === 0, `${noWild} -> ${withWild}`);
await page.locator('[data-testid="opt-wildcard"]').uncheck();

console.log('--- 替换 ---');
await setQuery('苹果');
await page.locator('[data-testid="tab-replace"]').click();
await page.locator('[data-testid="replace-input"]').fill('梨');
await page.screenshot({ path: shot('find-replace-replace-tab.png') });
await page.locator('[data-testid="replace-one"]').click();
let t = await texts();
ok('替换当前项只改一处', t.startsWith('梨 Apple apple 苹果'), t.slice(0, 40));
await setQuery('apple');
await page.locator('[data-testid="replace-input"]').fill('橙子');
await page.locator('[data-testid="replace-all"]').click();
t = await texts();
ok('全部替换改掉所有 apple', !/apple/i.test(t) && t.includes('橙子'), t.slice(0, 90));
ok('全部替换后计数归零', await count() === '0', await count());

console.log('--- 快捷键与错误 ---');
await page.keyboard.press('Control+h');
ok('Ctrl+H 打开替换 Tab', await page.locator('[data-testid="tab-replace"]').evaluate(el => el.classList.contains('on')));
await page.locator('[data-testid="find-close"]').click();
ok('关闭面板', await page.locator('[data-testid="find-panel"]').count() === 0);
ok('无页面运行时错误', errors.length === 0, errors.join(' | '));

await page.screenshot({ path: shot('find-replace-final.png') });
await browser.close();
console.log(`\nRESULT ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
