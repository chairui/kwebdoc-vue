import { exe, BASE_URL, fixture } from './_env.mjs'
// 工具栏微调回归：字体按钮固定宽截断 / 正文清样式 / 颜色面板无其他颜色 / 表格网格插入
import { chromium } from 'playwright-core';

const results = [];
let n = 0;
function check(name, cond, detail) {
  n++;
  results.push(`${cond ? 'PASS' : 'FAIL'} [${n}] ${name}${cond ? '' : ' :: ' + JSON.stringify(detail)}`);
}

const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
page.on('pageerror', e => results.push('PAGEERR ' + String(e)));
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(400);

await page.evaluate(() => {
  const ed = window.__kwebEd;
  let uid = 500;
  const para = (t) => ({ uid: ++uid, type: 'p', runs: [{ t: 'text', text: t }], indent: 0, lineSpacing: 1.0 });
  ed.doc.body = [para('目标段落文本。'), para('第二段。')];
  ed.loadDoc(ed.doc);
});
await page.waitForTimeout(300);

const clickDD = async (title) => {
  await page.locator(`.toolbar .dd-btn[title="${title}"]`).click();
  await page.waitForTimeout(200);
};
const reSel = async () => {
  await page.evaluate(() => { const ed = window.__kwebEd; ed.setSel({ pid: 501, off: 0 }, { pid: 501, off: 6 }) });
  await page.waitForTimeout(80);
};

// ---------- 1. 字体按钮固定宽度 ----------
const w1 = await page.evaluate(() => document.querySelector('.toolbar .dd-btn.font-btn').getBoundingClientRect().width);
// 应用一个长名字体后宽度不变
await clickDD('字体');
await page.evaluate(() => {
  const panel = document.querySelector('.dd-panel[data-panel="font"]');
  const item = [...panel.querySelectorAll('.dd-item')].find(i => i.textContent.includes('Times New Roman'));
  item.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
});
await page.waitForTimeout(200);
const w2 = await page.evaluate(() => document.querySelector('.toolbar .dd-btn.font-btn').getBoundingClientRect().width);
check('字体按钮固定宽度不随内容变化', Math.abs(w1 - w2) < 1 && w1 >= 140, { w1, w2 });
// 面板内长字体名截断（不溢出面板）
await clickDD('字体');
const noOverflow = await page.evaluate(() => {
  const panel = document.querySelector('.dd-panel[data-panel="font"]');
  const pr = panel.getBoundingClientRect();
  return [...panel.querySelectorAll('.dd-item .lbl')].every(l => l.scrollWidth <= l.clientWidth + 1 || l.clientWidth < pr.width);
});
check('字体面板长名截断无溢出', noOverflow, null);
await page.keyboard.press('Escape');
await page.mouse.click(900, 700);
await page.waitForTimeout(150);

// ---------- 2. 正文清理所有样式 ----------
await reSel();
await page.evaluate(() => {
  const ed = window.__kwebEd;
  // 先给选区涂上各种样式
  ed.setStyleProp('bold', true); ed.setStyleProp('italic', true);
  ed.setStyleProp('underline', true); ed.setStyleProp('color', '#FF0000');
  ed.setStyleProp('size', 20); ed.setStyleProp('hl', '#FFFF00');
});
await page.waitForTimeout(150);
let st = await page.evaluate(() => {
  const p = window.__kwebEd.doc.body[0];
  return { bold: p.runs[0].bold, color: p.runs[0].color, size: p.runs[0].size, hl: p.runs[0].hl };
});
check('前置：样式已应用', st.bold === true && st.color === '#FF0000' && st.size === 20, st);
await reSel();
await page.evaluate(() => { window.__kwebEd.runCmd ? null : null });
await page.evaluate(() => {
  // 通过 UI 路径：打开标题菜单选正文
});
await clickDD('段落样式');
await page.evaluate(() => {
  const panel = document.querySelector('.dd-panel[data-panel="heading"]');
  const item = [...panel.querySelectorAll('.dd-item')].find(i => i.textContent.trim() === '正文');
  item.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
});
await page.waitForTimeout(200);
st = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const p = ed.doc.body[0];
  return { bold: p.runs[0].bold, italic: p.runs[0].italic, underline: p.runs[0].underline,
           color: p.runs[0].color, size: p.runs[0].size, hl: p.runs[0].hl, type: p.type };
});
check('设为正文：字符样式全部清除', !st.bold && !st.italic && !st.underline && !st.color && st.size == null && !st.hl && st.type === 'p', st);

// ---------- 3. 颜色面板无其他颜色 ----------
await clickDD('字体颜色');
const colorPanel = await page.evaluate(() => {
  const panel = document.querySelector('.dd-panel[data-panel="color"]');
  return { hasOther: !!panel.querySelector('.other-color'), swatches: panel.querySelectorAll('.sw').length };
});
check('颜色面板：无其他颜色按钮、色板齐全', !colorPanel.hasOther && colorPanel.swatches === 71, colorPanel); // 1自动 + 60主题 + 10标准
await page.mouse.click(900, 700);
await page.waitForTimeout(150);

// ---------- 4. 插入表格网格 ----------
await clickDD('插入表格');
const grid = await page.evaluate(() => {
  const panel = document.querySelector('.dd-panel[data-panel="table"]');
  if (!panel) return null;
  return { label: panel.querySelector('.table-grid-label').textContent.trim(), cells: panel.querySelectorAll('.tg-cell').length };
});
check('表格网格：10x8=80 格', grid && grid.cells === 80, grid);
// 悬停第 4 列第 5 行 → 高亮 20 格 + 标签 "4x5 表格"
await page.evaluate(() => {
  const panel = document.querySelector('.dd-panel[data-panel="table"]');
  const cells = [...panel.querySelectorAll('.tg-cell')];
  cells[4 * 10 + 3].dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
});
await page.waitForTimeout(100);
const hover = await page.evaluate(() => {
  const panel = document.querySelector('.dd-panel[data-panel="table"]');
  return { label: panel.querySelector('.table-grid-label').textContent.trim(),
           on: panel.querySelectorAll('.tg-cell.on').length };
});
check('悬停高亮 4x5=20 格 + 标签', hover.on === 20 && hover.label === '4x5 表格', hover);
// 点击 → 插入 4 列 5 行表格
const tbUid = await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.caret = { pid: 502, off: 2 };
  ed.sel = ed.collapsedSel();
  ed.relayout();
  const before = ed.doc.body.filter(b => b.type === 'table').length;
  const panel = document.querySelector('.dd-panel[data-panel="table"]');
  const cells = [...panel.querySelectorAll('.tg-cell')];
  cells[4 * 10 + 3].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  return { before, uid: null };
});
await page.waitForTimeout(200);
st = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const tbs = ed.doc.body.filter(b => b.type === 'table');
  const tb = tbs[tbs.length - 1];
  return { nTables: tbs.length, cols: tb ? tb.colWidths.length : 0, rows: tb ? tb.rows.length : 0,
           label: document.querySelector('.dd-panel[data-panel="table"]') ? 'open' : 'closed' };
});
check('点击插入 5 行 4 列表格且面板关闭', st.nTables === 1 && st.cols === 4 && st.rows === 5 && st.label === 'closed', st);

// ---------- 5. 撤销插入 ----------
await page.evaluate(() => { window.__kwebEd.undo(); });
await page.waitForTimeout(120);
st = await page.evaluate(() => window.__kwebEd.doc.body.filter(b => b.type === 'table').length);
check('撤销：表格移除', st === 0, st);

console.log(results.join('\n'));
console.log(`\n${results.filter(r => r.startsWith('PASS')).length}/${n} 通过`);
await browser.close();
process.exit(results.some(r => r.startsWith('FAIL') || r.startsWith('PAGEERR')) ? 1 : 0);
