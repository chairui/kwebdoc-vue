// 专项：正文中点击光标后，工具栏字号下拉必须「还原」光标处真实字体大小选项。
// 复现的两个根因（2026-12-01）：
//  ① 无选区设置字号写入 typingStyle（待输入样式），但点击/方向键移动光标时从不清空，
//     导致 syncUi 一直用 typingStyle 覆盖 currentStyle，下拉停留在上次设置的值；
//  ② DOCX 常见非阶梯字号（13/11/20pt）不在中文字号阶梯 SIZES 里，下拉没有任何勾选项。
// 对照 kdocs：光标落到哪，字号框/下拉就回显哪处的磅值（不在阶梯内则直接显示磅值并给出可勾选项）。
import { exe, BASE_URL, fixture, shot } from './_env.mjs'
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('console: ' + m.text()); });
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => !!window.__kwebEd, null, { timeout: 15000 });
await page.waitForTimeout(300);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, JSON.stringify(extra)); } };

// 读取引擎 + 工具栏状态（checked 只在下拉打开时有意义）
const state = () => page.evaluate(() => {
  const ed = window.__kwebEd, cs = ed.currentStyle ? ed.currentStyle() : {};
  return {
    caret: { ...ed.caret },
    curSize: cs.size ?? null,
    typing: ed.typingStyle?.size ?? null,
    label: (document.querySelector('.dd-btn.size-btn .lab')?.textContent || '').trim(),
    checked: [...document.querySelectorAll('[data-panel="size"] .dd-item.checked')].map(e => e.textContent.trim()),
    ddCount: document.querySelectorAll('[data-panel="size"] .dd-item').length,
    ddOpen: !!document.querySelector('[data-panel="size"]'),
  };
});
const clickText = async (needle, dx = 12) => {
  await ensureClosed();
  const box = await page.evaluate(n => {
    const ed = window.__kwebEd, pageEl = ed.renderer.pageEls[0];
    const t = [...pageEl.querySelectorAll('svg text')].find(t => t.textContent.includes(n));
    if (!t) return null;
    const r = t.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  }, needle);
  if (!box) return false;
  await page.mouse.click(box.x + dx, box.y + box.h / 2);
  await page.waitForTimeout(200);
  return true;
};
// 用 size 按钮自身 toggle 关闭：不触碰正文光标、不误触发 setSel/typingStyle 清理
const ensureClosed = async () => {
  if (await page.locator('[data-panel="size"]').count()) {
    await page.locator('.dd-btn.size-btn').click();
    await page.waitForTimeout(120);
  }
};
const openSize = async () => {
  await ensureClosed();
  await page.locator('.dd-btn.size-btn').click();
  await page.waitForTimeout(140);
};
const seed = async (runs, off = 1) => {
  await ensureClosed();
  await page.evaluate(({ runs, off }) => {
    const ed = window.__kwebEd;
    ed.doc.body = [{ uid: 93001, type: 'p', align: 'left', indent: 0,
      runs: runs.map(r => ({ t: 'text', bold: false, italic: false, ...r })) }];
    ed.applyCaret({ pid: 93001, off }, false);
    ed.typingStyle = {};
    ed.relayout();
    ed.onStateChange();
  }, { runs, off });
  await page.waitForTimeout(200);
};

// ---- 1. 基础链路：点击不同字号的文字，label 与下拉勾选都还原 ----
await seed([{ text: 'AAAA小四十二', size: 12 }, { text: 'BBBB一号二六', size: 26 }], 1);
let s = await state();
ok('初始光标 12pt → 标签「小四」', s.curSize === 12 && s.label === '小四', s);
ok('点击 26pt 文字 → 还原「一号」', await clickText('BBBB') && (s = await state()).curSize === 26 && s.label === '一号', s);
await openSize();
s = await state();
ok('26pt 打开下拉勾选「一号」', s.checked.includes('一号') && s.ddCount === 14, s);
ok('点击 12pt 文字 → 还原「小四」', await clickText('AAAA') && (s = await state()).curSize === 12 && s.label === '小四', s);
await openSize();
s = await state();
ok('12pt 打开下拉勾选「小四」', s.checked.includes('小四'), s);

// ---- 2. 核心回归：无选区设置字号后点击光标，typingStyle 必须失效并还原 ----
await seed([{ text: 'AAAA小四十二', size: 12 }], 1);
await openSize();
await page.locator('[data-panel="size"] .dd-item').filter({ hasText: '一号' }).first().click();
await page.waitForTimeout(160);
s = await state();
ok('光标态设置 26pt 写入 typingStyle 并回显「一号」', s.typing === 26 && s.label === '一号', s);
await ensureClosed();
await clickText('AAAA', 30);
s = await state();
ok('点击光标后 typingStyle 已清空', s.typing === null, s);
ok('点击光标后还原光标处 12pt「小四」', s.curSize === 12 && s.label === '小四', s);
await openSize();
s = await state();
ok('点击光标后下拉勾选还原「小四」而非旧「一号」', s.checked.includes('小四') && !s.checked.includes('一号'), s);

// ---- 2b. 边界：设字号后点回同一 off，也应重读该处字符样式而还原 ----
await seed([{ text: 'AAAA小四十二', size: 12 }], 1);
await openSize();
await page.locator('[data-panel="size"] .dd-item').filter({ hasText: '一号' }).first().click();
await page.waitForTimeout(160);
s = await state();
ok('点回同一位置前 typingStyle=26 生效', s.typing === 26 && s.label === '一号', s);
await ensureClosed();
await clickText('AAAA', 30);
s = await state();
ok('鼠标点回正文后重读光标样式，typingStyle 清空', s.typing === null && s.label === '小四', s);

// ---- 3. 方向键移动光标同样让 typingStyle 失效 ----
await seed([{ text: 'AAAA小四十二', size: 12 }], 1);
await page.evaluate(() => { const ed = window.__kwebEd; ed.setStyleProp('size', 26); ed.onStateChange(); });
await page.waitForTimeout(120);
s = await state();
ok('方向键前 typingStyle=26 生效', s.typing === 26 && s.label === '一号', s);
await page.evaluate(() => window.__kwebEd.focusIME());
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(160);
s = await state();
ok('方向键移动光标后还原 12pt「小四」', s.typing === null && s.label === '小四', s);

// ---- 4. 非阶梯字号：下拉动态给出「当前字号」项并勾选 ----
for (const sz of [13, 11, 20]) {
  await seed([{ text: 'NNNN非阶梯字号', size: sz }], 2);
  await clickText('NNNN', 20);
  await openSize();
  s = await state();
  ok(`${sz}pt 下拉新增「${sz}」项并勾选`, s.checked.includes(String(sz)) && s.ddCount === 15, s);
  ok(`${sz}pt 标签回显磅值「${sz}」`, s.label === String(sz), s);
}
// 阶梯内字号不应多出动态项
await seed([{ text: 'AAAA小四十二', size: 12 }], 2);
await openSize();
s = await state();
ok('阶梯内字号下拉仍为 14 项', s.ddCount === 14 && s.checked.includes('小四'), s);

// ---- 5. 关键保护：连续输入仍继承刚设置的 typingStyle（未被光标移动清理误伤）----
await seed([{ text: 'AAAA', size: 12 }], 1);
await page.evaluate(() => window.__kwebEd.setStyleProp('size', 14));
await page.evaluate(() => window.__kwebEd.focusIME());
await page.keyboard.type('新字');
await page.waitForTimeout(200);
const typed = await page.evaluate(() => {
  const ed = window.__kwebEd;
  return ed.doc.body[0].runs.map(r => ({ text: r.text, size: r.size ?? null }));
});
ok('连续输入继承打字样式 14pt（清理逻辑不影响输入路径）', typed.some(r => r.size === 14), typed);

// ---- 6. 真实导入文档：点击光标还原，heading2=13pt 非阶梯值也有勾选项 ----
await ensureClosed();
await page.setInputFiles('input[type=file]', fixture('sample.docx'));
await page.waitForFunction(() => window.__kwebEd && window.__kwebEd.layout?.pages?.length > 1, null, { timeout: 30000 });
await page.waitForTimeout(600);
const third = await page.evaluate(() => {
  const ed = window.__kwebEd, pageEl = ed.renderer.pageEls[0];
  const ts = [...pageEl.querySelectorAll('svg text')].filter(t => (t.textContent || '').trim().length > 2);
  const t = ts[2]; if (!t) return null;
  const r = t.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height, text: t.textContent.trim().slice(0, 16) };
});
if (third) { await page.mouse.click(third.x + 10, third.y + third.h / 2); await page.waitForTimeout(200); }
s = await state();
ok('导入文档点击正文光标还原字号标签（非空占位）', s.label !== '字号' && s.curSize != null, s);
await openSize();
s = await state();
ok('导入文档打开下拉有勾选项', s.checked.length >= 1, s);

await page.screenshot({ path: shot('fontsize-restore.png') });
ok('无页面 JS 错误', errs.length === 0, errs.slice(0, 2).join(' | '));
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
