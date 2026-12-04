import { exe, BASE_URL, fixture } from './_env.mjs'
import { seedDoc } from './seed-doc.mjs'
// 回归：工具栏「清除格式」按钮（2026-11-27）
//  ① 按钮位置/图标/提示文案与 kdocs 一致
//  ② 有选区：选中的字符样式与段落样式全部清除；未选中部分不变
//  ③ 无选区：光标所在段落恢复纯文本
//  ④ 可撤销
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
await seedDoc(page);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra); } else { fail++; console.log('FAIL', name, extra); } };
const btn = page.locator('.toolbar button.clear-fmt-btn');

// ---------- 1) 按钮 ----------
const meta = await btn.evaluate(el => {
  const btns = [...(el.closest('.toolbar-main') || el.parentElement).querySelectorAll('button')];
  return { title: el.title, icon: !!el.querySelector('.ri-eraser-line'),
    prev: el.previousElementSibling?.title || '',
    idx: btns.indexOf(el), redoIdx: btns.findIndex(b => (b.title || '').startsWith('重做')) };
});
ok('清除格式按钮存在且带橡皮擦图标', meta.icon, JSON.stringify(meta));
ok('提示文案与 kdocs 一致', meta.title.startsWith('清除格式(清除所选内容的所有格式，只留下纯文本)'), meta.title);
ok('位于撤销/重做之后', meta.redoIdx >= 0 && meta.idx > meta.redoIdx, JSON.stringify(meta));

// ---------- 2) 选区清除：仅影响选中段落 ----------
const before = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const ps = ed.doc.body.filter(b => b.type === 'p');
  const p = ps[0];
  // 人为加上字符/段落格式，验证清除效果
  p.runs.forEach(r => { r.bold = true; r.size = 16; r.color = '#ff0000'; });
  Object.assign(p, { type: 'heading2', align: 'center', indent: 1, lineSpacing: 1.5 });
  ps[1].runs.forEach(r => { r.bold = true; r.size = 12; });
  Object.assign(ps[1], { align: 'right', indent: 2 });
  ed.relayout();
  ed.setSel({ pid: p.uid, off: 0 }, { pid: p.uid, off: ed.paraLen(p) });
  return { uid: p.uid, len: ed.paraLen(p),
    first: { type: p.type, align: p.align, runs: p.runs.map(r => ({ ...r })) },
    second: { type: ps[1].type, align: ps[1].align, indent: ps[1].indent,
      bold: ps[1].runs.some(r => r.bold), size: ps[1].runs.map(r => r.size || null) } };
});
ok('首段原本带格式', before.first.type !== 'p' || before.first.runs.some(r => r.bold || r.size), JSON.stringify(before.first).slice(0, 120));
await btn.click();
await page.waitForTimeout(220);
const after = await page.evaluate(uid => {
  const p = window.__kwebEd.doc.body.find(b => b.uid === uid);
  const ps = window.__kwebEd.doc.body.filter(b => b.type === 'p');
  return { first: { type: p.type, align: p.align, indent: p.indent, lineSpacing: p.lineSpacing,
      styled: p.runs.filter(r => r.bold || r.italic || r.underline || r.color || r.size || r.font || r.hl).length },
    second: { type: ps[1].type, align: ps[1].align, indent: ps[1].indent,
      bold: ps[1].runs.some(r => r.bold), size: ps[1].runs.map(r => r.size || null) } };
}, before.uid);
ok('选中段：字符样式清除', after.first.styled === 0, JSON.stringify(after.first));
ok('选中段：标题/对齐/缩进/行距复位',
  after.first.type === 'p' && after.first.align === 'left' && after.first.indent === 0 && after.first.lineSpacing === 1, JSON.stringify(after.first));
ok('未选中段落保持不变',
  after.second.type === before.second.type && after.second.align === before.second.align
  && after.second.indent === before.second.indent && after.second.bold === before.second.bold
  && JSON.stringify(after.second.size) === JSON.stringify(before.second.size), JSON.stringify(after.second));

// ---------- 3) 可撤销 ----------
await page.locator('.toolbar-main button[title^="撤销"]').click();
await page.waitForTimeout(220);
const undone = await page.evaluate(() => {
  // 撤销快照可能重建段落 uid，按位置取第一段（清除格式前的带格式段）
  const p = window.__kwebEd.doc.body.find(b => b.type === 'p' && (b.runs || []).length);
  return { type: p.type, bold: p.runs.some(r => r.bold), size: p.runs.some(r => r.size) };
});
ok('清除格式可撤销', undone.bold || undone.size, JSON.stringify(undone));

// ---------- 4) 无选区：光标所在段复位 ----------
const caret = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const ps = ed.doc.body.filter(b => b.type === 'p');
  const p = ps[0];
  ed.clearSel && ed.clearSel();
  ed.applyCaret({ pid: p.uid, off: 0 }, false);
  return { uid: p.uid };
});
await btn.click();
await page.waitForTimeout(220);
const caretAfter = await page.evaluate(uid => {
  const p = window.__kwebEd.doc.body.find(b => b.uid === uid);
  return { type: p.type, align: p.align, styled: p.runs.filter(r => r.bold || r.size || r.font || r.color || r.hl).length };
}, caret.uid);
ok('无选区时光标所在段恢复纯文本',
  caretAfter.type === 'p' && caretAfter.align === 'left' && caretAfter.styled === 0, JSON.stringify(caretAfter));

ok('无页面 JS 错误', errs.length === 0, errs.slice(0, 2).join(' | '));
console.log(`\nRESULT ${pass} pass / ${fail} fail`);
await browser.close();
process.exit(fail ? 1 : 0);
