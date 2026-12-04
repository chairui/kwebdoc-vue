import { exe, BASE_URL, fixture, shot } from './_env.mjs'
// 专项：kdocs 风格「增大字号 / 减小字号」按钮与快捷键
//  ① 字号下拉右侧新增 A+ / A− 两个按钮，提示文案带 ⌘] / ⌘[
//  ② 按中文字号阶梯跳转：五号(10.5，空白文档默认) → 小四(12) → 四号(14)
//  ③ 正文选区/光标、页眉编辑态、Ctrl+] / Ctrl+[ 均可生效
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('console: ' + m.text()); });
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => !!window.__kwebEd, null, { timeout: 10000 });
await page.waitForTimeout(300);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra); } else { fail++; console.log('FAIL', name, extra); } };

async function seed(size = null) {
  await page.evaluate(sz => {
    const ed = window.__kwebEd;
    ed.doc.body = [{ uid: 92001, type: 'p', align: 'left', indent: 0,
      runs: [{ t: 'text', text: '字号测试段落', size: sz, bold: false, italic: false }] }];
    ed.applyCaret({ pid: 92001, off: 2 }, false);
    ed.typingStyle = {};
    ed.relayout();
  }, size);
  await page.waitForTimeout(60);
}
const curSize = () => page.evaluate(() => {
  const ed = window.__kwebEd;
  return { run: ed.doc.body[0].runs[0].size ?? null, uiSize: ed._state ? ed._state.fontSize : null,
    typing: ed.typingStyle?.size ?? null };
});

const inc = page.locator('.toolbar button.fs-step-btn').first();
const dec = page.locator('.toolbar button.fs-step-btn').last();
ok('工具栏新增两个字号步进按钮', await page.locator('.toolbar button.fs-step-btn').count() === 2);
const titles = await page.evaluate(() => [...document.querySelectorAll('.toolbar button.fs-step-btn')].map(b => b.title || b.dataset.tipText));
ok('按钮提示含增大/减小字号与 ⌘] / ⌘[', titles.some(t => /增大字号.*\]/.test(t)) && titles.some(t => /减小字号.*\[/.test(t)), JSON.stringify(titles));
const icons = await page.evaluate(() => [...document.querySelectorAll('.toolbar button.fs-step-btn svg.fs-ico')].map(svg => ({
  paths: svg.querySelectorAll('path').length,
  viewBox: svg.getAttribute('viewBox'),
  fill: svg.querySelector('path')?.getAttribute('fill'),
  fillRule: svg.querySelector('path')?.getAttribute('fill-rule'),
  d: svg.querySelector('path')?.getAttribute('d') || '',
  text: svg.textContent.trim(),
})));
ok('按钮使用腾讯文档同款 SVG 图标（25×24 实心 A+/A−）', icons.length === 2
  && icons.every(i => i.paths === 1 && i.viewBox === '0 0 25 24'
    && /^#4[56]4D5A$/.test(i.fill || '') && i.fillRule === 'evenodd' && i.text === '')
  && icons[0].d.startsWith('M19.027 7.251v-2.25')
  && icons[1].d.startsWith('M12.17 5.002h-1.788'), JSON.stringify(icons));
ok('按钮出现在字号下拉与加粗之间', await page.evaluate(() =>
  !!document.querySelector('.toolbar .tgroup .dd + button.fs-step-btn + button.fs-step-btn + span.tb-divider + button .ri-bold')));

// 默认字号（10.5pt = 五号，kdocs 空白文档）增大 → 12pt（小四）
await seed(null);
await inc.click();
let s = await curSize();
ok('默认字号增大到 12pt', s.typing === 12, JSON.stringify(s));
ok('字号下拉标签同步为小四', (await page.locator('.dd-btn.size-btn .lab').innerText()).trim() === '小四');

// 继续增大 → 14pt；减小 → 12pt → 10.5pt → 9pt
await inc.click();
s = await curSize();
ok('12pt 再增大到 14pt', s.typing === 14, JSON.stringify(s));
await dec.click();
await dec.click();
await dec.click();
s = await curSize();
ok('连续减小到 12pt → 10.5pt → 9pt', s.typing === 9, JSON.stringify(s));

// 无选中内容时写入 typingStyle（新输入文字继承）
await seed(null);
await inc.click();
s = await curSize();
ok('光标态设置写入 typingStyle', s.typing === 12, JSON.stringify(s));
await page.evaluate(() => window.__kwebEd.focusIME());
await page.keyboard.type('新字');
s = await page.evaluate(() => {
  const runs = window.__kwebEd.doc.body[0].runs;
  return { last: runs[runs.length - 1]?.size ?? null, all: runs.map(r => r.size ?? null) };
});
ok('后续输入继承增大后的字号', s.all.includes(12), JSON.stringify(s));

// 快捷键 Ctrl+] / Ctrl+[
await seed(12);
await page.evaluate(() => window.__kwebEd.focusIME());
await page.keyboard.press('Control+BracketRight');
s = await curSize();
ok('Ctrl+] 增大字号', s.run === 12 && s.typing === 14, JSON.stringify(s));
await page.keyboard.press('Control+BracketLeft');
s = await curSize();
ok('Ctrl+[ 减小字号', s.typing === 12, JSON.stringify(s));

// 选区格式：两段不同字号，选中后统一增大
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.doc.body = [{ uid: 92001, type: 'p', align: 'left', indent: 0, runs: [
    { t: 'text', text: '甲乙', size: 12 }, { t: 'text', text: '丙丁', size: 12 }] }];
  ed.sel = { anchorPid: 92001, anchorOff: 0, focusPid: 92001, focusOff: 4 };
  ed.relayout();
});
await inc.click();
s = await page.evaluate(() => window.__kwebEd.doc.body[0].runs.map(r => r.size ?? null));
ok('选区统一增大字号', JSON.stringify(s) === JSON.stringify([14, 14]), JSON.stringify(s));

// 字号按钮固定宽度：不同标签（小四 / 小初 / 10.5）不引起右侧按钮位移
await seed(null);
const sizeBtn = page.locator('.toolbar .dd-btn.size-btn');
const b1 = await sizeBtn.boundingBox();
const i1 = await inc.boundingBox();
ok('字号按钮宽度固定为 82px', Math.abs(b1.width - 82) < 0.5, JSON.stringify(b1));
await sizeBtn.click();
await page.waitForTimeout(100);
await page.locator('[data-panel="size"] .dd-item').filter({ hasText: '小初' }).first().click();
await page.waitForTimeout(100);
const b2 = await sizeBtn.boundingBox();
const i2 = await inc.boundingBox();
ok('切换字号后按钮宽度与右侧位置不变', Math.abs(b2.width - b1.width) < 0.01
  && Math.abs(i2.x - i1.x) < 0.01, JSON.stringify({ b1, b2, i1x: i1.x, i2x: i2.x }));
ok('下拉标签更新为小初', (await sizeBtn.locator('.lab').innerText()).trim() === '小初');

// 悬停提示气泡
await dec.hover();
await page.waitForTimeout(80);
await inc.hover();
await page.waitForTimeout(450);
const tip = await page.locator('.toolbar-tip').first().textContent().catch(() => '');
ok('悬停显示 kdocs 风格提示气泡', /增大字号/.test(tip || ''), String(tip));
await page.screenshot({ path: shot('fontsize-step.png') });

ok('无页面 JS 错误', errs.length === 0, errs.slice(0, 2).join(' | '));
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
