import { exe, BASE_URL, fixture, shot } from './_env.mjs'
// 专项：窄屏工具栏折叠 / 展开（对标 kdocs 截图）
//  ① 宽屏工具栏整体水平居中；字号步进图标与 B/I/U/S 大小接近
//  ② 窄屏折叠条保留撤销/重做/格式刷/清除格式 + 加粗/斜体/下划线/删除线 + 更多功能
//  ③ 点「…」展开完整工具栏；折叠条已有的按钮不在展开面板重复出现
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('console: ' + m.text()); });
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => !!window.__kwebEd, null, { timeout: 10000 });
await page.waitForTimeout(250);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra); } else { fail++; console.log('FAIL', name, extra); } };
const visible = sel => page.locator(sel).isVisible();

ok('宽屏显示完整工具栏', await visible('.toolbar-main') && !(await visible('.toolbar-compact')));

// 宽屏工具栏整体水平居中（toolbar-main 不再 flex:1 撑满）
const center = await page.evaluate(() => {
  const t = document.querySelector('.toolbar').getBoundingClientRect();
  const m = document.querySelector('.toolbar-main').getBoundingClientRect();
  return { toolbar: Math.round(t.left + t.width / 2), main: Math.round(m.left + m.width / 2),
    left: Math.round(m.left - t.left), right: Math.round(t.right - m.right) };
});
ok('宽屏工具栏内容水平居中', Math.abs(center.main - center.toolbar) <= 2
  && Math.abs(center.left - center.right) <= 2, JSON.stringify(center));

// A+/A− 与 B/I/U/S 图标尺寸接近
const iconSize = await page.evaluate(() => {
  const rect = sel => { const el = document.querySelector(sel); if (!el) return null;
    const r = el.getBoundingClientRect(); return { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; };
  return { inc: rect('.toolbar button.fs-step-btn svg.fs-ico'),
    bold: rect('.toolbar-main button[title^="加粗"] i'),
    italic: rect('.toolbar-main button[title^="斜体"] i'),
    underline: rect('.toolbar-main button[title^="下划线"] i') };
});
ok('字号步进图标与 B/I/U/S 图标大小接近', iconSize.inc && iconSize.bold
  && Math.abs(iconSize.inc.h - iconSize.bold.h) <= 2
  && Math.abs(iconSize.inc.h - iconSize.italic.h) <= 2
  && Math.abs(iconSize.inc.h - iconSize.underline.h) <= 2, JSON.stringify(iconSize));

// 收窄窗口
await page.setViewportSize({ width: 900, height: 760 });
await page.waitForTimeout(150);
ok('窄屏显示折叠条', await visible('.toolbar-compact') && !(await visible('.toolbar-main')));
const compactText = await page.locator('.toolbar-compact').innerText();
ok('折叠条不再出现「菜单 / 插入」', !/菜单/.test(compactText) && !/插入/.test(compactText)
  && await page.locator('.compact-menu-btn, .compact-insert-btn').count() === 0, compactText);
const styleTitles = await page.evaluate(() => ['加粗', '斜体', '下划线', '删除线'].map(k =>
  !!document.querySelector(`.toolbar-compact button[title^="${k}"]`)));
ok('折叠条保留加粗/斜体/下划线/删除线', styleTitles.every(Boolean), JSON.stringify(styleTitles));
ok('折叠条保留更多功能', await page.locator('.toolbar-compact .compact-more').count() === 1);
await page.screenshot({ path: shot('toolbar-collapsed.png') });

// 更多功能：展开完整工具栏
const more = page.locator('.compact-more');
await more.click();
await page.waitForTimeout(120);
ok('点「更多功能」展开完整工具栏', await visible('.toolbar-main'));
// 折叠条已有的操作不在展开面板重复出现
const dup = await page.evaluate(() => {
  const g = document.querySelector('.toolbar-main > .tgroup');
  const hidden = k => {
    const b = [...document.querySelectorAll('.toolbar-main button')].find(x => (x.title || '').startsWith(k));
    return b ? getComputedStyle(b).display === 'none' : false;
  };
  return { display: g ? getComputedStyle(g).display : 'missing',
    undo: !!document.querySelector('.toolbar-compact button[title^="撤销"]'),
    redo: !!document.querySelector('.toolbar-compact button[title^="重做"]'),
    clear: !!document.querySelector('.toolbar-compact button[title="清除格式"]'),
    boldHidden: hidden('加粗'), italicHidden: hidden('斜体'),
    underlineHidden: hidden('下划线'), strikeHidden: hidden('删除线') };
});
ok('展开面板隐藏与折叠条重复的撤销/重做/格式刷/清除格式', dup.display === 'none' && dup.undo && dup.redo && dup.clear, JSON.stringify(dup));
ok('展开面板隐藏与折叠条重复的 B/I/U/S', dup.boldHidden && dup.italicHidden && dup.underlineHidden && dup.strikeHidden, JSON.stringify(dup));
const box = await page.locator('.toolbar-main').boundingBox();
const docBox = await page.locator('.editor-scroll, .editor-wrap, .page-canvas').first().boundingBox().catch(() => null);
ok('展开面板浮动在工具栏下方', box && box.y > 40, JSON.stringify(box));
await page.screenshot({ path: shot('toolbar-expanded.png') });

// 窄屏展开态：下拉面板需盖住工具栏浮层，而不是被工具栏遮住下半截
await page.locator('.toolbar-main button[title="字体"]').click();
await page.waitForTimeout(120);
const ddLayer = await page.evaluate(() => {
  const p = document.querySelector('.dd-panel[data-panel="font"]');
  const m = document.querySelector('.toolbar-main.open');
  if (!p || !m) return null;
  const pr = p.getBoundingClientRect(), mr = m.getBoundingClientRect();
  const hit = document.elementFromPoint(pr.left + 30, pr.top + 30);
  return { panelTop: Math.round(pr.top), mainBottom: Math.round(mr.bottom),
    panelZ: Number(getComputedStyle(p).zIndex), mainZ: Number(getComputedStyle(m).zIndex),
    topHitIsPanel: !!hit && p.contains(hit) };
});
ok('窄屏展开态下拉面板覆盖工具栏而不是被遮挡', ddLayer && ddLayer.panelTop < ddLayer.mainBottom
  && ddLayer.panelZ > ddLayer.mainZ && ddLayer.topHitIsPanel, JSON.stringify(ddLayer));
await page.screenshot({ path: shot('narrow-dropdown.png') });
await page.keyboard.press('Escape');
await page.waitForTimeout(80);

// 展开态点击工具按钮不应立刻收起
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.doc.body = [{ uid: 93001, type: 'p', align: 'left', indent: 0,
    runs: [{ t: 'text', text: '窄屏字号测试', size: null }] }];
  ed.applyCaret({ pid: 93001, off: 2 }, false);
  ed.typingStyle = {};
  ed.relayout();
});
await page.locator('.toolbar-main button.fs-step-btn').first().click();
await page.waitForTimeout(80);
// 空白文档默认字号已改为五号 10.5pt（kdocs 口径），增大一档 = 12pt「小四」（旧默认 12pt 时为 14）。
ok('展开态字号按钮仍可用', await page.evaluate(() => window.__kwebEd.typingStyle?.size === 12));
ok('展开态点击按钮后面板保持展开', await visible('.toolbar-main'));

// 再次点击收起
await more.click();
await page.waitForTimeout(80);
ok('再点「更多功能」收起', !(await visible('.toolbar-main')));

// 恢复宽屏
await page.setViewportSize({ width: 1400, height: 900 });
await page.waitForTimeout(120);
ok('恢复宽屏后回到完整工具栏', await visible('.toolbar-main') && !(await visible('.toolbar-compact')));

ok('无页面 JS 错误', errs.length === 0, errs.slice(0, 2).join(' | '));
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
