import { exe, BASE_URL, fixture } from './_env.mjs'
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.setInputFiles('input[type=file]', fixture('vmerge-test.docx'));
await page.waitForTimeout(1500);

// 1. vMerge 解析验证
const model = await page.evaluate(() => {
  const tb = window.__kwebEd.doc.body.find(b => b.type === 'table');
  return {
    nCols: tb.colWidths.length,
    rows: tb.rows.map(r => r.cells.map(c => ({ s: c.colSpan || 1, r: c.rowSpan || 1, t: c.paras.map(p => p.runs.map(x => x.text).join('')).join('') })))
  };
});
console.log('vMerge 解析:', JSON.stringify(model, null, 0));

// 2. 空单元格点击 → 光标 x 应在单元格内容左缘（不等于 0 / 不在页边）
await page.evaluate(() => {
  const ed = window.__kwebEd;
  for (let i = 0; i < ed.layout.pages.length; i++) {
    if (ed.layout.pages[i].body.some(x => x.kind === 'tablerow')) { ed.renderer.pageEls[i].scrollIntoView({ block: 'center' }); return; }
  }
});
await page.waitForTimeout(500);
// 找空单元格：第2行（原始第二行只有 C2）→ 找 B 列延续区（无 tableline 的空区）
// 点击 row2（index 1）中列2 C2 左侧的空延续单元格
const rect = await page.evaluate(() => {
  const ed = window.__kwebEd;
  // 直接从布局找第 2 个 tablerow（vMerge 延续行）
  const rows = [];
  for (const pg of ed.layout.pages) for (const it of pg.body) if (it.kind === 'tablerow') rows.push(it);
  const r2 = rows[1];
  if (!r2) return null;
  // 找第一页 svg
  const pi = ed.layout.pages.findIndex(pg => pg.body.includes(r2));
  const el = ed.renderer.pageEls[pi];
  const pr = el.getBoundingClientRect();
  return { dr: r2.drawRects.map(d => ({ x: d.x, w: d.w, h: Math.round(d.h) })), pageLeft: pr.left, zoom: ed.zoom };
});
console.log('第2行 rects:', JSON.stringify(rect));
// 点击第2行第一个 rect（延续区，无文字）中部
const cellX = rect.pageLeft + rect.dr[0].x * rect.zoom + rect.dr[0].w * rect.zoom * 0.4;
// y: 需要行的屏幕位置 → 重新算
const rowY = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const rows = [];
  for (let i = 0; i < ed.layout.pages.length; i++) for (const it of ed.layout.pages[i].body) if (it.kind === 'tablerow') rows.push({ it, i });
  const r2 = rows[1];
  const pr = ed.renderer.pageEls[r2.i].getBoundingClientRect();
  return pr.top + r2.it.y * ed.zoom + r2.it.height * 0.5;
});
await page.mouse.click(cellX, rowY);
await page.waitForTimeout(400);
const caret1 = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const svg = [...document.querySelectorAll('svg')].find(s => s.querySelector('.kcaret'));
  const c = svg.querySelector('.kcaret');
  const ctx = ed.tableContext();
  return { x: Math.round(parseFloat(c.getAttribute('x1'))), y: Math.round(parseFloat(c.getAttribute('y1'))),
           ctx: ctx ? { rowIdx: ctx.rowIdx, colIdx: ctx.grid ? ctx.grid.colIdx : null } : null,
           menu: !!document.querySelector('.table-menu') };
});
console.log('点击空延续格 → 光标:', JSON.stringify(caret1));

// 3. 点击普通空单元格（插入行产生的空格）— 用菜单插入行后再点
await page.click('.table-menu button[title="上方插入行"]').catch(e => console.log('no menu?'));
await page.waitForTimeout(400);
const model2 = await page.evaluate(() => {
  const tb = window.__kwebEd.doc.body.find(b => b.type === 'table');
  return tb.rows.map(r => r.cells.map(c => ({ s: c.colSpan || 1, r: c.rowSpan || 1 })));
});
console.log('插入行后模型:', JSON.stringify(model2));

// 4. 删除含 rowSpan 起始的行 → ghost 逻辑
await page.evaluate(() => { const ed = window.__kwebEd; const tb = ed.doc.body.find(b => b.type === 'table'); ed.caret = { pid: tb.rows[0].cells[0].paras[0].uid, off: 0 }; ed.sel = ed.collapsedSel(); ed.relayout(); });
await page.waitForTimeout(300);
await page.evaluate(() => document.querySelector('.table-menu button[title="删除"]').click());
await page.waitForTimeout(200);
await page.evaluate(() => [...document.querySelectorAll('.table-menu .tm-panel button')].find(b => b.textContent.includes('删除行')).click());
await page.waitForTimeout(400);
const model3 = await page.evaluate(() => {
  const tb = window.__kwebEd.doc.body.find(b => b.type === 'table');
  return tb.rows.map(r => r.cells.map(c => ({ s: c.colSpan || 1, r: c.rowSpan || 1, t: c.paras.map(p => p.runs.map(x => x.text).join('')).join('') })));
});
console.log('删除首行(含B跨3行起始)后:', JSON.stringify(model3));
console.log('errors:', errs.slice(0, 4));
await browser.close();
