import { exe, BASE_URL, fixture } from './_env.mjs'
// 回归：kdocs 风格格式刷——按钮入口、抓格式、字符/段落样式、单击一次、双击连续、Esc 退出、刷子光标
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
const inject = () => page.evaluate(() => {
  const ed = window.__kwebEd;
  const proto = ed.doc.body.find(b => b.type === 'p');
  const mk = (t, i, style) => ({ ...proto, uid: 98000 + i,
    runs: [{ ...(proto.runs[0] || {}), t: 'text', text: t, ...(style || {}) }] });
  ed.doc.body = [
    Object.assign(mk('源文字', 0, { bold: true, color: '#ff0000', size: 16 }), { align: 'center', indent: 2 }),
    mk('目标一', 1),
    mk('目标二', 2),
  ];
  ed.loadDoc(ed.doc);
});
const sel = (a, b) => page.evaluate(([pid, o1, o2]) => {
  window.__kwebEd.setSel({ pid, off: o1 }, { pid, off: o2 });
}, [a, b, 3]);
const state = (i) => page.evaluate((idx) => {
  const p = window.__kwebEd.doc.body[idx];
  return { bold: p.runs[0].bold, color: p.runs[0].color, size: p.runs[0].size, align: p.align, indent: p.indent };
}, i);

await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.__kwebEd, null, { timeout: 20000 });

console.log('--- 按钮入口与提示 ---');
const btn = page.locator('[data-testid="format-painter"]');
ok('工具栏存在格式刷按钮', await btn.count() === 1);
ok('tooltip 文案与 kdocs 一致', await btn.getAttribute('title') === '格式刷(双击可连续使用，按【Esc】键退出)');

console.log('--- 引擎抓取与应用（字符 + 段落） ---');
await inject();
const cap = await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.setSel({ pid: 98000, off: 0 }, { pid: 98000, off: 3 });
  return ed.captureFormat();
});
ok('抓取到字符样式（粗体/颜色/字号）', cap.char.bold === true && cap.char.color === '#ff0000' && cap.char.size === 16, JSON.stringify(cap.char));
ok('抓取到段落样式（居中/缩进）', cap.para.align === 'center' && cap.para.indent === 2, JSON.stringify(cap.para));

const r1 = await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.setSel({ pid: 98000, off: 0 }, { pid: 98000, off: 3 });
  ed.startFormatPainter(false);
  ed.setSel({ pid: 98001, off: 0 }, { pid: 98001, off: 3 });
  ed.applyFormatPainter();
  return { on: !!ed._formatPainter };
});
const t1 = await state(1);
ok('字符样式已刷到目标（粗体/红/16pt）', t1.bold === true && t1.color === '#ff0000' && t1.size === 16, JSON.stringify(t1));
ok('段落样式已刷到目标（居中/缩进2）', t1.align === 'center' && t1.indent === 2, JSON.stringify(t1));
ok('单击模式应用后自动退出', r1.on === false);

console.log('--- 双击连续模式 ---');
const r2 = await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.setSel({ pid: 98000, off: 0 }, { pid: 98000, off: 3 });
  ed.startFormatPainter(true);
  const afterStart = !!ed._formatPainter;
  ed.setSel({ pid: 98001, off: 0 }, { pid: 98001, off: 3 });
  ed.applyFormatPainter();
  const afterFirst = !!ed._formatPainter;
  ed.setSel({ pid: 98002, off: 0 }, { pid: 98002, off: 3 });
  ed.applyFormatPainter();
  const afterSecond = !!ed._formatPainter;
  return { afterStart, afterFirst, afterSecond };
});
ok('连续模式启动后激活', r2.afterStart === true);
ok('连续模式刷第一段后仍激活', r2.afterFirst === true);
ok('连续模式可刷第二段仍激活', r2.afterSecond === true);
const t2 = await state(2);
ok('第二段也拿到源格式', t2.bold === true && t2.color === '#ff0000' && t2.align === 'center', JSON.stringify(t2));

console.log('--- Esc 退出与刷子光标 ---');
await page.keyboard.press('Escape');
const off = await page.evaluate(() => ({
  on: !!window.__kwebEd._formatPainter,
  ui: window.__kwebEd ? null : null,
}));
ok('Esc 退出格式刷', off.on === false);
const cursorCls = await page.locator('.viewport').evaluate(el => el.classList.contains('format-painter-mode'));
ok('退出后刷子光标样式移除', cursorCls === false);

console.log('--- 真实 UI 点击（单击按钮进入 / 再次点击退出） ---');
await inject();
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.setSel({ pid: 98000, off: 0 }, { pid: 98000, off: 3 });
});
const pageXBefore = await page.locator('.canvas-unit').first().evaluate(el => el.getBoundingClientRect().x);
await btn.click();
await page.waitForTimeout(350); // 越过 260ms 单击延迟
ok('单击按钮进入格式刷', await page.evaluate(() => !!window.__kwebEd._formatPainter));
ok('进入后 viewport 有刷子光标 class', await page.locator('.viewport').evaluate(el => el.classList.contains('format-painter-mode')));
const pageXAfter = await page.locator('.canvas-unit').first().evaluate(el => el.getBoundingClientRect().x);
ok('进入格式刷后页面位置不左移', Math.abs(pageXAfter - pageXBefore) < 1, `before=${pageXBefore} after=${pageXAfter}`);
await btn.click();
await page.waitForTimeout(350);
ok('再次单击按钮退出格式刷', await page.evaluate(() => !window.__kwebEd._formatPainter));

console.log('--- 真实鼠标交互：单击刷段落 / 拖选刷字符 ---');
await inject();
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.setSel({ pid: 98000, off: 0 }, { pid: 98000, off: 3 });
});
await btn.click();
await page.waitForTimeout(350);
const linePos = await page.evaluate(() => {
  const pg = window.__kwebEd.layout.pages[0];
  const l = (pg.body || [])[1];
  const r = document.querySelector('.canvas-unit').getBoundingClientRect();
  return { x: r.x + (l.x0 || 152), y: r.y + (l.y || 110) };
});
// 拖选目标一前 3 字
await page.mouse.move(linePos.x + 2, linePos.y);
await page.mouse.down();
await page.mouse.move(linePos.x + 45, linePos.y, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(150);
const realRun = await state(1);
ok('真实拖选：选中字符刷上格式', realRun.bold === true && realRun.color === '#ff0000', JSON.stringify(realRun));
ok('真实拖选：段落样式生效', realRun.align === 'center' && realRun.indent === 2, JSON.stringify(realRun));
ok('真实拖选后单次模式自动退出', await page.evaluate(() => !window.__kwebEd._formatPainter));

ok('无运行时错误', errors.length === 0, errors.join('|'));

console.log(`\n=== ${pass} passed, ${fail} failed ===`);
await browser.close();
process.exit(fail ? 1 : 0);
