import { exe, BASE_URL, fixture, shot } from './_env.mjs'
import { seedDoc } from './seed-doc.mjs'
// 回归：状态栏右下角「选中字符数」（2026-11-28）
//  ① 无选区时不显示；有选区时显示「已选 N 字符」
//  ② 单段 / 反向 / 跨段选区计数正确，与编辑器接口一致
//  ③ 图片与零宽占位符不计入（与「字数」口径一致）
//  ④ 取消选区后提示消失
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('console: ' + m.text()); });
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => !!window.__kwebEd);
await page.waitForTimeout(300);
await seedDoc(page);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra); } else { fail++; console.log('FAIL', name, extra); } };

const label = async () => {
  const n = await page.locator('.sb-selcount').count();
  return n ? (await page.locator('.sb-selcount').innerText()).trim() : null;
};
const setSel = async (a, b) => {
  await page.evaluate(([a, b]) => {
    const ed = window.__kwebEd;
    ed.setSel({ pid: a.pid, off: a.off }, { pid: b.pid, off: b.off });
    ed.refreshSel();
  }, [a, b]);
  await page.waitForTimeout(80);
};
const clearSel = async () => {
  await page.evaluate(() => {
    const ed = window.__kwebEd;
    ed.sel = ed.collapsedSel();
    ed.refreshSel();
  });
  await page.waitForTimeout(80);
};

// 取正文中前两个非空段落作为样本
const paras = await page.evaluate(() => {
  const ed = window.__kwebEd;
  return ed.doc.body.filter(b => (b.type === 'p' || b.type === 'heading1') && ed.paraLen(b) >= 8).slice(0, 2)
    .map(p => ({ uid: p.uid, len: ed.paraLen(p), text: p.runs.filter(r => r.t === 'text').map(r => r.text).join('').slice(0, 8) }));
});
ok('样本段落可用', paras.length === 2, JSON.stringify(paras));
const [p0, p1] = paras;

// 1) 无选区
ok('无选区时不显示选中字数', await label() === null, String(await label()));

// 2) 单段选区
await setSel({ pid: p0.uid, off: 1 }, { pid: p0.uid, off: 6 });
ok('单段选中 5 字符', await label() === '已选 5 字符', String(await label()));
const apiCount = await page.evaluate(() => window.__kwebEd.selectionCharCount());
ok('编辑器接口返回 5', apiCount === 5, String(apiCount));

// 3) 反向选区
await setSel({ pid: p0.uid, off: 6 }, { pid: p0.uid, off: 1 });
ok('反向拖选仍为 5 字符', await label() === '已选 5 字符', String(await label()));

// 4) 跨段选区：p0 末 2 字符 + p1 前 3 字符
await setSel({ pid: p0.uid, off: p0.len - 2 }, { pid: p1.uid, off: 3 });
ok('跨段选中 2+3=5 字符', await label() === '已选 5 字符', String(await label()));

// 5) 图片/零宽占位符不计入
await page.evaluate(uid => {
  const ed = window.__kwebEd;
  const p = ed.doc.body.find(b => b.uid === uid);
  p.runs = [{ t: 'text', text: '\uFFFC\u200Babcde', bold: false, italic: false, underline: false, strike: false, color: null, size: null, font: null, hl: null }];
  ed.loadDoc(ed.doc);
}, p0.uid);
await page.waitForTimeout(200);
await setSel({ pid: p0.uid, off: 0 }, { pid: p0.uid, off: 7 });
ok('图片/零宽占位符不计入（7 段内实际 5 字符）', await label() === '已选 5 字符', String(await label()));

// 6) 取消选区
await clearSel();
ok('取消选区后提示消失', await label() === null, String(await label()));

// 7) 位置：右下角缩放控件左侧
await setSel({ pid: p1.uid, off: 0 }, { pid: p1.uid, off: 6 });
const pos = await page.evaluate(() => {
  const s = document.querySelector('.sb-selcount'), z = document.querySelector('.sb-zoom');
  if (!s || !z) return null;
  const a = s.getBoundingClientRect(), b = z.getBoundingClientRect();
  return { right: Math.round(window.innerWidth - a.right), gap: Math.round(b.left - a.right), sameRow: Math.abs(a.top - b.top) < 6 };
});
ok('提示位于右下角缩放左侧同一行', !!pos && pos.right < 160 && pos.gap > 0 && pos.gap < 30 && pos.sameRow, JSON.stringify(pos));

await page.screenshot({ path: shot('selection-count.png') });
ok('无页面 JS 错误', errs.length === 0, errs.slice(0, 2).join(' | '));

console.log(`\n结果：${pass} PASS / ${fail} FAIL`);
await browser.close();
process.exit(fail ? 1 : 0);
