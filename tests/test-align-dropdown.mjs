import { exe, BASE_URL, fixture, shot } from './_env.mjs'
// 专项：对齐方式收进单一下拉（对标 kdocs 截图）
//  ① 工具栏不再有 4 个独立对齐按钮；只有一个「对齐方式」下拉按钮
//  ② 下拉 4 项纯图标、当前项蓝色勾选，选中后写回段落 align 并关闭
//  ③ 触发器图标随当前对齐变化；菜单定位固定、工具栏不位移
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => !!window.__kwebEd, null, { timeout: 10000 });
await page.waitForTimeout(300);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra); } else { fail++; console.log('FAIL', name, extra); } };

// 一段干净正文，光标落在首段
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const base = ed.doc.body.find(b => b.type === 'p') || { uid: 1, type: 'p', align: 'left' };
  ed.doc.body = [{ ...base, uid: 91001, type: 'p', align: 'left', indent: 0,
    runs: [{ t: 'text', text: '对齐测试段落', bold: false, italic: false, underline: false,
      strike: false, color: null, size: null, font: null, hl: null }] }];
  ed.applyCaret({ pid: 91001, off: 0 }, false);
  ed.relayout();
});

const entry = page.locator('.toolbar button[title="对齐方式"]');
const countOld = await page.evaluate(() =>
  [...document.querySelectorAll('.toolbar button')].filter(b => ['左对齐', '居中', '右对齐', '两端对齐'].includes(b.title)).length);
ok('四个独立对齐按钮已收起', countOld === 0, 'old=' + countOld);
ok('只保留一个对齐方式下拉按钮', await entry.count() === 1);

const xBefore = (await entry.boundingBox()).x;
await entry.click();
await page.waitForTimeout(180);
const menu = await page.evaluate(() => {
  const p = document.querySelector('[data-panel="align"]');
  if (!p) return null;
  const r = p.getBoundingClientRect();
  return { items: [...p.querySelectorAll('.align-item')].map(d => ({
    icon: d.querySelector('.align-ico')?.className, checked: d.classList.contains('checked'),
    checkVisible: getComputedStyle(d.querySelector('.check')).visibility !== 'hidden' })),
    left: r.left, top: r.top, width: r.width };
});
ok('下拉包含 4 个对齐图标项', menu && menu.items.length === 4
  && menu.items.map(i => i.icon.replace('align-ico', '').trim()).join('|')
    === 'ri-align-left|ri-align-center|ri-align-right|ri-align-justify', JSON.stringify(menu?.items));
ok('当前左对齐项显示蓝色勾选', menu?.items[0].checked && menu.items[0].checkVisible
  && menu.items.slice(1).every(i => !i.checked), JSON.stringify(menu?.items));

const btnBox = await entry.boundingBox();
ok('菜单左对齐按钮、下方 4px 打开、宽 112px', Math.abs(menu.left - btnBox.x) < 1
  && Math.abs(menu.top - btnBox.y - btnBox.height - 4) < 1 && Math.abs(menu.width - 112) < 1,
  JSON.stringify({ menu, btnBox }));
ok('打开菜单后工具栏按钮不位移', Math.abs(btnBox.x - xBefore) < 0.01, `${xBefore} -> ${btnBox.x}`);

// 依次选择居中 / 右对齐 / 两端对齐
for (const [idx, align, icon] of [[1, 'center', 'ri-align-center'], [2, 'right', 'ri-align-right'], [3, 'justify', 'ri-align-justify']]) {
  if (await page.locator('[data-panel="align"]').count() === 0) {
    await entry.click();
    await page.waitForTimeout(120);
  }
  await page.evaluate(i => {
    const item = document.querySelectorAll('[data-panel="align"] .align-item')[i];
    item.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  }, idx);
  await page.waitForTimeout(150);
  const state = await page.evaluate(() => ({
    align: window.__kwebEd.doc.body[0].align,
    uiAlign: window.__kwebEd && document.querySelector('.toolbar button[title="对齐方式"] i')?.className,
    open: !!document.querySelector('[data-panel="align"]'),
  }));
  ok(`选择 ${align} 后写回段落并关闭菜单`, state.align === align && !state.open, JSON.stringify(state));
  ok(`触发器图标切换为 ${icon}`, (state.uiAlign || '').includes(icon), JSON.stringify(state));

  await entry.click();
  await page.waitForTimeout(120);
  const checked = await page.evaluate(() => [...document.querySelectorAll('[data-panel="align"] .align-item')]
    .map(d => d.classList.contains('checked')));
  ok(`${align} 项在重开后保持勾选`, JSON.stringify(checked) === JSON.stringify([0, 1, 2, 3].map(i => i === idx)), JSON.stringify(checked));
  await entry.click(); // 再次点击收起，保证下一轮从关闭态开始
  await page.waitForTimeout(80);
  ok(`${align} 菜单可再次收起`, await page.locator('[data-panel="align"]').count() === 0);
}

// 点击菜单外部关闭
await entry.click();
await page.waitForTimeout(120);
await page.screenshot({ path: shot('align-dropdown.png') });
await page.evaluate(() => document.querySelector('.editor-wrap, .editor')?.dispatchEvent(
  new MouseEvent('mousedown', { bubbles: true, cancelable: true })) || document.body.dispatchEvent(
    new MouseEvent('mousedown', { bubbles: true, cancelable: true })));
await page.waitForTimeout(100);
ok('点击外部关闭对齐菜单', await page.locator('[data-panel="align"]').count() === 0);

// 页眉编辑态：对齐下拉同样可用，勾选态取编辑域当前段落
await page.evaluate(() => window.__kwebEd.beginHFInline('header', 0));
await page.waitForTimeout(250);
await entry.click();
await page.waitForTimeout(120);
await page.evaluate(() => document.querySelectorAll('[data-panel="align"] .align-item')[1]
  .dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })));
await page.waitForTimeout(150);
const hfState = await page.evaluate(() => ({
  align: document.querySelector('.hf-inline-edit .hf-p')?.style.textAlign,
  checked: [...document.querySelectorAll('.toolbar button[title="对齐方式"] i')].map(i => i.className),
}));
ok('页眉编辑态可通过对齐下拉设置居中', hfState.align === 'center'
  && hfState.checked.some(c => c.includes('ri-align-center')), JSON.stringify(hfState));

ok('无页面 JS 错误', errs.length === 0, errs.slice(0, 2).join(' | '));
console.log(`\nRESULT ${pass} pass / ${fail} fail`);
await browser.close();
process.exit(fail ? 1 : 0);
