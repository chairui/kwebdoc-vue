import { exe, BASE_URL, fixture } from './_env.mjs'
// kdocs 风格工具栏下拉：字体/字号/标题/行距/字体颜色/突出显示 回归测试
import { chromium } from 'playwright-core';

let ok = 0, bad = [];
const check = (name, cond, detail) => {
  if (cond) { ok++; console.log('PASS', name); }
  else { bad.push(name); console.log('FAIL', name, JSON.stringify(detail)); }
};

const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
page.on('pageerror', e => console.log('PAGEERR', String(e)));
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(400);

await page.evaluate(() => {
  const ed = window.__kwebEd;
  let uid = 400;
  const para = (t) => ({ uid: ++uid, type: 'p', runs: [{ t: 'text', text: t }], indent: 0, lineSpacing: 1.0 });
  ed.doc.body = [para('第一条 测试段落一。'), para('第二条 测试段落二。'), para('第三条 测试段落三。')];
  ed.loadDoc(ed.doc);
});
await page.waitForTimeout(300);

// 选中 P1 前 6 字符「第一条 测」
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.setSel({ pid: 401, off: 0 }, { pid: 401, off: 6 });
});
await page.waitForTimeout(150);

const runAt = () => page.evaluate(() => {
  const ed = window.__kwebEd;
  return ed.doc.body[0].runs[0];
});
const paraAt = (i) => page.evaluate((idx) => {
  const ed = window.__kwebEd;
  return ed.doc.body[idx];
}, i);
const openPanel = (id) => page.evaluate((pid) => {
  const btn = [...document.querySelectorAll('.toolbar .dd-btn')].find(b =>
    b.closest('.dd') && (b.getAttribute('title') === pid || b.parentElement.querySelector('.dd-btn')?.getAttribute('title') === pid));
  return !!btn;
}, id);

// 面板按钮按 title 找（字体/字号/突出显示/字体颜色/段落样式/行间距）
const clickDD = async (title) => {
  const btn = page.locator(`.toolbar .dd-btn[title="${title}"]`);
  await btn.click({ button: 'left', force: true });
};
// mousedown.prevent → click 不触发？按钮用的是 mousedown 事件，playwright click 会先 mousedown 再 mouseup+click，
// mousedown 已切换面板，click 无害。
const panelItem = (text, panelSel) => page.locator(`${panelSel || '.dd-panel'} .dd-item`, { hasText: text }).first();

// ---------- 1. 字体 ----------
await clickDD('字体');
await page.waitForTimeout(150);
let panelVisible = await page.locator('[data-panel="font"]').isVisible();
check('字体：面板打开', panelVisible, {});
await page.locator('.dd-search input').fill('仿宋');
await page.waitForTimeout(100);
let itemCount = await page.locator('[data-panel="font"] .dd-item').count();
check('字体：搜索过滤到 1 项', itemCount === 1, itemCount);
await page.locator('[data-panel="font"] .dd-item').first().click();
await page.waitForTimeout(150);
let r = await runAt();
check('字体：选中文字应用仿宋', (r.font || '').includes('仿宋'), r.font);
const recents = await page.evaluate(() => JSON.parse(localStorage.getItem('kweb-font-recents') || '[]'));
check('字体：最近使用已记录', recents.length === 1 && recents[0].includes('仿宋'), recents);
// 重开面板：最近使用区 + 勾选
await clickDD('字体');
await page.waitForTimeout(120);
let hasRecent = await page.locator('[data-panel="font"] .dd-sec').first().textContent().catch(() => '');
await page.keyboard.press('Escape').catch(() => {});
await page.locator('body').click({ position: { x: 700, y: 600 } });
await page.waitForTimeout(120);
let closed = (await page.locator('[data-panel="font"]').count()) === 0;
check('字体：重开显示最近使用分区', String(hasRecent).includes('最近使用'), hasRecent);
check('字体：点击外部关闭面板', closed, {});

// ---------- 2. 字号 ----------
await page.evaluate(() => { window.__kwebEd.setSel({ pid: 401, off: 0 }, { pid: 401, off: 6 }) });
await page.waitForTimeout(100);
await clickDD('字号');
await page.waitForTimeout(120);
panelVisible = await page.locator('[data-panel="size"]').isVisible();
let sizeCount = await page.locator('[data-panel="size"] .dd-item').count();
check('字号：面板打开且 14 项（初号~小六）', panelVisible && sizeCount === 14, sizeCount);
await page.locator('[data-panel="size"] .dd-item', { hasText: '三号' }).first().click();
await page.waitForTimeout(150);
r = await runAt();
check('字号：三号 = 16pt', r.size === 16, r.size);

// ---------- 3. 标题 ----------
await page.evaluate(() => { window.__kwebEd.setSel({ pid: 401, off: 0 }, { pid: 401, off: 6 }) });
await page.waitForTimeout(100);
await clickDD('段落样式');
await page.waitForTimeout(120);
panelVisible = await page.locator('[data-panel="heading"]').isVisible();
check('标题：面板打开', panelVisible, {});
const h1Style = await page.locator('[data-panel="heading"] .dd-item', { hasText: '标题 1' }).first()
  .evaluate(el => ({ fs: getComputedStyle(el).fontSize, fw: getComputedStyle(el).fontWeight }));
check('标题：标题 1 项以粗体大字预览', parseInt(h1Style.fs) >= 16 && parseInt(h1Style.fw) >= 600, h1Style);
await page.locator('[data-panel="heading"] .dd-item', { hasText: '标题 1' }).first().click();
await page.waitForTimeout(150);
let p = await paraAt(0);
check('标题：para.type = heading1', p.type === 'heading1', p.type);
r = await runAt();
check('标题：套用 16pt 加粗', r.size === 16 && r.bold === true, r);
check('标题：标题 1 默认居中', p.align === 'center', p.align);

// ---------- 4. 行距 ----------
await page.evaluate(() => { window.__kwebEd.setSel({ pid: 401, off: 0 }, { pid: 401, off: 6 }) });
await page.waitForTimeout(100);
await clickDD('行间距');
await page.waitForTimeout(120);
panelVisible = await page.locator('[data-panel="spacing"]').isVisible();
let spCount = await page.locator('[data-panel="spacing"] .dd-item').count();
check('行距：面板打开（7 倍数 + 其他）', panelVisible && spCount === 8, spCount);
await page.locator('[data-panel="spacing"] .dd-item', { hasText: '1.5' }).first().click();
await page.waitForTimeout(150);
p = await paraAt(0);
check('行距：1.5 倍生效', p.lineSpacing === 1.5, p.lineSpacing);
// 其他(M)… → 弹窗自定义
await page.evaluate(() => { window.__kwebEd.setSel({ pid: 401, off: 0 }, { pid: 401, off: 6 }) });
await page.waitForTimeout(100);
await clickDD('行间距');
await page.waitForTimeout(120);
await page.locator('[data-panel="spacing"] .dd-item', { hasText: '其他' }).first().click();
await page.waitForTimeout(150);
const dlgVisible = await page.locator('.dialog').isVisible();
check('行距：其他 → 弹窗打开', dlgVisible, {});
await page.locator('.dialog input[type="number"]').fill('2.25');
await page.locator('.dialog .btn-primary').click();
await page.waitForTimeout(150);
p = await paraAt(0);
check('行距：自定义 2.25 生效', p.lineSpacing === 2.25, p.lineSpacing);

// ---------- 5. 字体颜色 ----------
await page.evaluate(() => { window.__kwebEd.setSel({ pid: 401, off: 0 }, { pid: 401, off: 6 }) });
await page.waitForTimeout(100);
await clickDD('字体颜色');
await page.waitForTimeout(120);
panelVisible = await page.locator('[data-panel="color"]').isVisible();
let gridCount = await page.locator('[data-panel="color"] .color-grid:not(.std) .sw').count();
let stdCount = await page.locator('[data-panel="color"] .color-grid.std .sw').count();
check('字体颜色：面板打开（主题 60 色 + 标准色 10）', panelVisible && gridCount === 60 && stdCount === 10, { gridCount, stdCount });
await page.locator('[data-panel="color"] .color-grid.std .sw[title="#FF0000"]').click();
await page.waitForTimeout(150);
r = await runAt();
check('字体颜色：红色应用', (r.color || '').toUpperCase() === '#FF0000', r.color);
// 自动 → 清除
await clickDD('字体颜色');
await page.waitForTimeout(120);
await page.locator('[data-panel="color"] .auto-item').click();
await page.waitForTimeout(150);
r = await runAt();
check('字体颜色：自动清除颜色', !r.color, r.color);

// ---------- 6. 突出显示 ----------
await page.evaluate(() => { window.__kwebEd.setSel({ pid: 401, off: 0 }, { pid: 401, off: 6 }) });
await page.waitForTimeout(100);
await clickDD('突出显示');
await page.waitForTimeout(120);
panelVisible = await page.locator('[data-panel="hl"]').isVisible();
let hlCount = await page.locator('[data-panel="hl"] .sw').count();
check('突出显示：面板打开（无 + 15 色）', panelVisible && hlCount === 15, hlCount);
await page.locator('[data-panel="hl"] .sw[title="#FFFF00"]').click();
await page.waitForTimeout(150);
r = await runAt();
check('突出显示：黄色 hl = #FFFF00', (r.hl || '').toUpperCase() === '#FFFF00', r.hl);
const hasHlRect = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const svg = ed.renderer.pageEls[0];
  return !!svg.querySelector('rect[fill="#FFFF00"]');
});
check('突出显示：SVG 渲染高亮矩形', hasHlRect, {});
// 换色为绿色
await page.evaluate(() => { window.__kwebEd.setSel({ pid: 401, off: 0 }, { pid: 401, off: 6 }) });
await page.waitForTimeout(100);
await clickDD('突出显示');
await page.waitForTimeout(120);
await page.locator('[data-panel="hl"] .sw[title="#00FF00"]').click();
await page.waitForTimeout(150);
r = await runAt();
check('突出显示：切换绿色', (r.hl || '').toUpperCase() === '#00FF00', r.hl);
// 无 → 清除
await page.evaluate(() => { window.__kwebEd.setSel({ pid: 401, off: 0 }, { pid: 401, off: 6 }) });
await page.waitForTimeout(100);
await clickDD('突出显示');
await page.waitForTimeout(120);
await page.locator('[data-panel="hl"] .dd-item', { hasText: '无' }).first().click();
await page.waitForTimeout(150);
r = await runAt();
check('突出显示：无 → 清除 hl', !r.hl, r.hl);
const noHlRect = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const svg = ed.renderer.pageEls[0];
  return !svg.querySelector('rect[fill="#FFFF00"], rect[fill="#00FF00"]');
});
check('突出显示：清除后 SVG 无高亮矩形', noHlRect, {});

// ---------- 7. 撤销一致性 ----------
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.undo();
});
await page.waitForTimeout(150);
r = await runAt();
check('撤销：hl 撤销恢复为绿色', (r.hl || '').toUpperCase() === '#00FF00', r.hl);

console.log(`\n${ok}/${ok + bad.length}`);
if (bad.length) process.exit(1);
await browser.close();
