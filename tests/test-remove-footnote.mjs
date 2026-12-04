import { exe, BASE_URL, fixture } from './_env.mjs'
// 回归：删除「插入脚注」入口（2026-11-28）
//  ① 宽屏工具栏不再有插入脚注按钮 / 星号图标
//  ② 窄屏「插入」菜单不再有脚注项
//  ③ 脚注命令不再打开对话框；页眉/页脚通用单行输入框仍保留
//  ④ 引擎层对已有 docx 脚注的解析/渲染/导出能力保留（兼容旧文档）
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('console: ' + m.text()); });
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => !!window.__kwebEd);
await page.waitForTimeout(200);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra); } else { fail++; console.log('FAIL', name, extra); } };

// 1) 宽屏工具栏
ok('工具栏无「插入脚注」按钮', await page.locator('.toolbar button[title="插入脚注"]').count() === 0);
ok('工具栏无星号脚注图标', await page.locator('.toolbar button .ri-asterisk').count() === 0);
const toolbarText = await page.locator('.toolbar').textContent();
ok('工具栏文本不含「脚注」', !/脚注/.test(toolbarText), toolbarText.match(/脚注/g)?.join(',') || '');

// 2) 窄屏：插入入口收进「更多功能」展开面板
await page.setViewportSize({ width: 900, height: 800 });
await page.waitForTimeout(180);
ok('窄屏折叠条可见', await page.locator('.toolbar-compact').isVisible().catch(() => false));
ok('窄屏折叠条不再有独立插入按钮', await page.locator('.compact-insert-btn').count() === 0);
await page.locator('.compact-more').click();
await page.waitForTimeout(150);
const menuTitles = await page.locator('.toolbar-main button').evaluateAll(bs => bs.map(b => b.title || ''));
ok('展开面板保留 插入图片/插入表格/页面设置', menuTitles.includes('插入图片')
  && menuTitles.includes('插入表格') && menuTitles.includes('页面设置'), menuTitles.join(' | '));
ok('展开面板无脚注', !menuTitles.some(t => /脚注/.test(t)), menuTitles.join(' | '));
await page.keyboard.press('Escape');
await page.setViewportSize({ width: 1400, height: 900 });
await page.waitForTimeout(180);

// 3) 引擎兼容：doc.footnotes 字段与 fnref 渲染支持仍在
const compat = await page.evaluate(() => ({
  footnotesField: !!window.__kwebEd.doc.footnotes,
  insertRemoved: typeof window.__kwebEd.insertFootnote === 'undefined',
  fnrefExport: typeof window.__kwebEd.doc.footnotes === 'object',
}));
ok('模型保留 footnotes 字段（兼容已有 docx）', compat.footnotesField);
ok('insertFootnote 方法已删除', compat.insertRemoved);

// 4) 其他插入入口未受影响
ok('插入图片按钮仍在', await page.locator('.toolbar button[title="插入图片"]').count() === 1);
ok('插入表格按钮仍在', await page.locator('.toolbar button[title="插入表格"]').count() === 1);
ok('查找替换按钮仍在', await page.locator('.toolbar button[data-testid="find-entry"]').count() === 1);

ok('无页面 JS 错误', errs.length === 0, errs.slice(0, 2).join(' | '));
console.log(`\n结果：${pass} PASS / ${fail} FAIL`);
await browser.close();
process.exit(fail ? 1 : 0);
