import { exe, BASE_URL, fixture } from './_env.mjs'
// 表格剪贴板：整表克隆复制/剪切/粘贴 + 框选单元格 + 降级路径 回归测试
// 定位一律用结构（列宽/文本），避免 uid 记账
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

// 文档：P1 / 表格A(2行3列, 第2行首格跨2列+底纹) / P2 / 表格B(1行1列) / P3
await page.evaluate(() => {
  const ed = window.__kwebEd;
  let uid = 1000;
  const para = (t) => ({ uid: ++uid, type: 'p', runs: [{ t: 'text', text: t }], indent: 0, lineSpacing: 1.0 });
  const cell = (t, extra) => Object.assign({ colSpan: 1, paras: [{ uid: ++uid, type: 'p', runs: [{ t: 'text', text: t }] }] }, extra || {});
  const tbA = {
    type: 'table', colWidths: [120, 160, 140],
    rows: [
      { cells: [cell('甲1', { shade: '#FFF2CC' }), cell('乙1'), cell('丙1')] },
      { cells: [Object.assign(cell('甲2甲2'), { colSpan: 2 }), cell('丙2')] },
    ]
  };
  tbA.uid = ++uid;
  const tbB = { type: 'table', colWidths: [200], rows: [{ cells: [cell('B表')] }] };
  tbB.uid = ++uid;
  ed.doc.body = [para('开头段落。'), tbA, para('粘贴目标段。'), tbB, para('结尾段落。')];
  ed.loadDoc(ed.doc);
});
await page.waitForTimeout(300);

// 事件驱动辅助：合成 copy/cut/paste（内部剪贴板匹配 text）
await page.evaluate(() => {
  const ed = window.__kwebEd;
  window.__clipEvent = (type) => {
    const dt = new DataTransfer();
    if (type === 'paste') dt.setData('text/plain', ed._clip ? ed._clip.text : '');
    ed.ime.dispatchEvent(new ClipboardEvent(type, { clipboardData: dt, bubbles: true, cancelable: true }));
    return dt;
  };
});

const bodyShape = () => page.evaluate(() => {
  const ed = window.__kwebEd;
  return ed.doc.body.map(b => b.type === 'table'
    ? { t: 'table', uid: b.uid, cols: b.colWidths, rows: b.rows.map(r => r.cells.map(c => ({ s: c.colSpan || 1, shade: c.shade || null, txt: c.paras.map(p => p.runs.map(x => x.text || '').join('')).join('') }))) }
    : { t: 'para', uid: b.uid, txt: b.runs.map(r => r.text || '').join('') });
});

// ---------- 1. 整表文字选区 → 复制 → 块快照 ----------
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const tb = ed.doc.body.find(b => b.type === 'table' && b.colWidths.length === 3);
  ed.setSel({ pid: tb.rows[0].cells[0].paras[0].uid, off: 0 }, { pid: tb.rows[1].cells[tb.rows[1].cells.length - 1].paras[0].uid, off: 2 });
  window.__clipEvent('copy');
});
await page.waitForTimeout(100);
let st = await page.evaluate(() => {
  const c = window.__kwebEd._clip;
  return { kinds: c.blocks.map(b => b.kind), cols: c.blocks[0].table ? c.blocks[0].table.colWidths : null };
});
check('整表复制：块快照 = [table]', st.kinds.length === 1 && st.kinds[0] === 'table', st);
check('整表复制：列宽保留', JSON.stringify(st.cols) === '[120,160,140]', st.cols);

// ---------- 2. 粘贴到「粘贴目标段。」中间 → 表格整块插入 ----------
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const p = ed.doc.body.find(b => b.type === 'p' && b.runs[0].text.includes('粘贴目标'));
  ed.caret = { pid: p.uid, off: 2 };
  ed.sel = ed.collapsedSel();
  ed.relayout();
  window.__clipEvent('paste');
});
await page.waitForTimeout(150);
st = await bodyShape();
const tbPaste = st.find(x => x.t === 'table' && x.cols.length === 3 && x.rows.length === 2);
check('粘贴：新表格插入（2行3列）', !!tbPaste, st.map(x => x.t + JSON.stringify(x.cols || '')));
check('粘贴：单元格文本一致', tbPaste && JSON.stringify(tbPaste.rows.map(r => r.map(c => c.txt))) === JSON.stringify([['甲1', '乙1', '丙1'], ['甲2甲2', '丙2']]), tbPaste && tbPaste.rows);
check('粘贴：底纹保留', tbPaste && tbPaste.rows[0][0].shade === '#FFF2CC', tbPaste && tbPaste.rows[0][0].shade);
check('粘贴：跨列保留（第2行首格 colSpan=2）', tbPaste && tbPaste.rows[1][0].s === 2, tbPaste && tbPaste.rows[1].map(c => c.s));
const dup = await page.evaluate(() => {
  const ids = [];
  for (const b of window.__kwebEd.doc.body) { ids.push(b.uid); if (b.type === 'table') for (const row of b.rows) for (const c of row.cells) for (const p of c.paras) ids.push(p.uid); }
  return new Set(ids).size === ids.length;
});
check('粘贴：无重复 uid', dup, {});

// ---------- 3. 剪切 3 列表 → 表格移除、光标不悬挂 ----------
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const tb = ed.doc.body.find(b => b.type === 'table' && b.colWidths.length === 3);
  ed.setSel({ pid: tb.rows[0].cells[0].paras[0].uid, off: 0 }, { pid: tb.rows[1].cells[tb.rows[1].cells.length - 1].paras[0].uid, off: 2 });
  window.__cutTbUid = tb.uid;
  window.__cutTbUid = tb.uid;
  window.__dbgBefore = ed.doc.body.map(b => b.type === 'table'
    ? 'T' + b.uid + '[' + b.rows.map(r => r.cells.map(c => c.paras.map(p => p.uid + ':' + p.runs.map(x => x.text || '').join('')).join('|')).join(' // ')).join(' // ') + ']'
    : 'P' + b.uid + ':' + b.runs.map(r => r.text || '').join(''));
  window.__clipEvent('cut');
});
await page.waitForTimeout(150);
st = await bodyShape();
const cutTbUid = await page.evaluate(() => window.__cutTbUid);
check('剪切：原 3 列表已移除', !st.some(x => x.t === 'table' && x.uid === cutTbUid), st.map(x => x.t + ':' + x.uid));
const caretOk = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const inBody = ed.doc.body.find(b => b.uid === ed.caret.pid);
  const inCell = ed.doc.body.some(b => b.type === 'table' && b.rows.some(r => r.cells.some(c => c.paras.some(p => p.uid === ed.caret.pid))));
  return !!(inBody || inCell);
});
check('剪切：光标不悬挂', caretOk, {});
check('剪切：删除点段落保留尾部文本', st.some(x => x.t === 'para' && x.txt.includes('标段。')), st.filter(x => x.t === 'para').map(x => x.txt));

// ---------- 4. 剪切的内容粘贴回来 → 结构完整 ----------
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const p = ed.doc.body.find(b => b.type === 'p' && b.runs[0].text.includes('标段'));
  ed.caret = { pid: p.uid, off: 0 };
  ed.sel = ed.collapsedSel();
  ed.relayout();
  window.__clipEvent('paste');
});
await page.waitForTimeout(150);
st = await bodyShape();
const tbBack = st.find(x => x.t === 'table' && JSON.stringify(x.cols) === '[120,160,140]');
check('剪切→粘贴：表格结构完整回归', !!tbBack && tbBack.rows.length === 2 && tbBack.rows[1][0].s === 2 && tbBack.rows[0][0].shade === '#FFF2CC', tbBack);

// ---------- 5. 框选单元格路径：cellSel 复制/剪切 ----------
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const tb = ed.doc.body.find(b => b.type === 'table' && b.colWidths.length === 3);
  ed.selectCellRange(tb, 0, 0, 1, 2); // 全表框选
  window.__clipEvent('copy');
});
await page.waitForTimeout(100);
st = await page.evaluate(() => {
  const c = window.__kwebEd._clip;
  return { kinds: c.blocks.map(b => b.kind), cols: c.blocks[0].table.colWidths, rows: c.blocks[0].table.rows.length };
});
check('框选复制：整表快照', st.kinds[0] === 'table' && st.rows === 2 && JSON.stringify(st.cols) === '[120,160,140]', st);
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const tb = ed.doc.body.find(b => b.type === 'table' && b.colWidths.length === 3);
  window.__cellCutTbUid = tb.uid;
  ed.selectCellRange(tb, 0, 0, 1, 2);
  window.__clipEvent('cut');
});
await page.waitForTimeout(150);
st = await bodyShape();
const tablesNow = st.filter(x => x.t === 'table');
const cellCutUid = await page.evaluate(() => window.__cellCutTbUid);
check('框选剪切：被框选表格移除、B 表保留', !st.some(x => x.t === 'table' && x.uid === cellCutUid) && st.some(x => x.t === 'table' && x.uid === 1008), st.map(x => x.t + ':' + x.uid));

// ---------- 6. 表格粘贴到另一个表格的单元格内 → 降级为段落 ----------
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const tbB = ed.doc.body.find(b => b.type === 'table' && b.colWidths.length === 1);
  const p = tbB.rows[0].cells[0].paras[0];
  ed.caret = { pid: p.uid, off: 2 };
  ed.sel = ed.collapsedSel();
  ed.relayout();
  window.__clipEvent('paste');
});
await page.waitForTimeout(150);
st = await bodyShape();
const bRow = st.find(x => x.t === 'table' && x.cols.length === 1);
check('降级粘贴：B 表仍 1 格、无嵌套', bRow && bRow.rows.length === 1 && bRow.rows[0].length === 1, bRow);
check('降级粘贴：单元格内出现表格文本', bRow && /甲1|乙1|丙1|甲2/.test(bRow.rows[0][0].txt), bRow && bRow.rows[0][0].txt);

// ---------- 7. 格内局部选区 → 按段落复制（不整表） ----------
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const tbB = ed.doc.body.find(b => b.type === 'table' && b.colWidths.length === 1);
  const p = tbB.rows[0].cells[0].paras[0];
  ed.cellSel = null;
  ed.setSel({ pid: p.uid, off: 0 }, { pid: p.uid, off: 1 });
  window.__clipEvent('copy');
});
await page.waitForTimeout(100);
st = await page.evaluate(() => window.__kwebEd._clip.blocks.map(b => b.kind));
check('格内局部复制：纯段落快照', st.every(k => k === 'para'), st);

// ---------- 8. 撤销剪切恢复表格（undo 穿过后续粘贴直到剪切点） ----------
for (let i = 0; i < 3; i++) {
  st = await bodyShape();
  if (st.some(x => x.t === 'table' && x.cols.length === 3)) break;
  await page.evaluate(() => { window.__kwebEd.undo(); });
  await page.waitForTimeout(120);
}
st = await bodyShape();
check('撤销：3列表格恢复', st.some(x => x.t === 'table' && x.cols.length === 3), st.map(x => x.t + JSON.stringify(x.cols || '')));

console.log(`\n${ok}/${ok + bad.length}`);
if (bad.length) process.exit(1);
await browser.close();
